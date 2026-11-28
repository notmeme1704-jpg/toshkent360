package uz.shaharnazorati.app.data

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import uz.shaharnazorati.app.BuildConfig
import java.util.concurrent.TimeUnit

class ApiClient(var baseUrl: String = BuildConfig.DEFAULT_BASE_URL) {
    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
        .build()

    var authToken: String = ""

    private fun buildUrl(path: String): String {
        val cleanBase = baseUrl.trimEnd('/')
        return "$cleanBase$path"
    }

    private fun requestBuilder(path: String): Request.Builder {
        val b = Request.Builder().url(buildUrl(path))
        if (authToken.isNotBlank()) {
            b.addHeader("Authorization", "Bearer $authToken")
        }
        return b
    }

    private suspend fun executeJson(request: Request): JSONObject = withContext(Dispatchers.IO) {
        client.newCall(request).execute().use { response ->
            val bodyStr = response.body?.string().orEmpty()
            val json = if (bodyStr.isNotBlank()) JSONObject(bodyStr) else JSONObject()
            if (!response.isSuccessful) {
                throw Exception(json.optString("error", "Server xatosi: ${response.code}"))
            }
            json
        }
    }

    suspend fun getMeta(): AppMeta {
        val json = executeJson(requestBuilder("/api/meta").get().build())
        val dArr = json.getJSONArray("districts")
        val districts = (0 until dArr.length()).map { i ->
            val d = dArr.getJSONObject(i)
            val mArr = d.getJSONArray("mahallas")
            DistrictInfo(
                name = d.getString("name"),
                lat = d.getDouble("lat"),
                lng = d.getDouble("lng"),
                mahallas = (0 until mArr.length()).map { mArr.getString(it) }
            )
        }
        val cArr = json.getJSONArray("categories")
        return AppMeta(
            appName = json.getString("appName"),
            slogan = json.getString("slogan"),
            fineAmountUzs = json.getInt("fineAmountUzs"),
            termsCheckboxText = json.getString("termsCheckboxText"),
            districts = districts,
            categories = (0 until cArr.length()).map { cArr.getString(it) }
        )
    }

    suspend fun getStats(): PlatformStats {
        val json = executeJson(requestBuilder("/api/stats").get().build())
        return PlatformStats(
            total = json.optInt("total"),
            resolved = json.optInt("resolved"),
            underReview = json.optInt("underReview"),
            awaitingVerification = json.optInt("awaitingVerification"),
            finesApplied = json.optInt("finesApplied")
        )
    }

    suspend fun requestOtp(role: String, phone: String, email: String = "", password: String = ""): String {
        val payload = JSONObject().apply {
            put("role", role)
            put("phone", phone)
            put("email", email)
            put("password", password)
        }
        val req = requestBuilder("/api/auth/request-otp")
            .post(payload.toString().toRequestBody("application/json".toMediaType()))
            .build()
        val json = executeJson(req)
        return json.optString("demoCode", "")
    }

    suspend fun aholiLogin(
        fullName: String,
        email: String,
        phone: String,
        code: String,
        tuman: String,
        mahalla: String,
        termsAccepted: Boolean
    ): UserSession {
        val payload = JSONObject().apply {
            put("fullName", fullName)
            put("email", email)
            put("phone", phone)
            put("code", code)
            put("tuman", tuman)
            put("mahalla", mahalla)
            put("termsAccepted", termsAccepted)
        }
        val req = requestBuilder("/api/auth/aholi/login")
            .post(payload.toString().toRequestBody("application/json".toMediaType()))
            .build()
        val json = executeJson(req)
        authToken = json.getString("token")
        return parseUser(json.getJSONObject("user"))
    }

    suspend fun hokimLogin(
        email: String,
        password: String,
        phone: String,
        code: String
    ): UserSession {
        val payload = JSONObject().apply {
            put("email", email)
            put("password", password)
            put("phone", phone)
            put("code", code)
        }
        val req = requestBuilder("/api/auth/hokim/login")
            .post(payload.toString().toRequestBody("application/json".toMediaType()))
            .build()
        val json = executeJson(req)
        authToken = json.getString("token")
        return parseUser(json.getJSONObject("user"))
    }

    suspend fun getReports(tuman: String = "", status: String = "", mine: Boolean = false): List<ProblemReport> {
        val params = mutableListOf<String>()
        if (tuman.isNotBlank()) params.add("tuman=${Uri.encode(tuman)}")
        if (status.isNotBlank()) params.add("status=${Uri.encode(status)}")
        if (mine) params.add("mine=1")
        val q = if (params.isNotEmpty()) "?${params.joinToString("&")}" else ""
        val json = executeJson(requestBuilder("/api/reports$q").get().build())
        val arr = json.getJSONArray("reports")
        return (0 until arr.length()).map { parseReport(arr.getJSONObject(it)) }
    }

    suspend fun submitReport(
        context: Context,
        title: String,
        category: String,
        description: String,
        tuman: String,
        mahalla: String,
        addressDetail: String,
        latitude: Double,
        longitude: Double,
        isPublicProblem: Boolean,
        termsAccepted: Boolean,
        mediaUris: List<Uri>
    ): ProblemReport = withContext(Dispatchers.IO) {
        val builder = MultipartBody.Builder().setType(MultipartBody.FORM)
            .addFormDataPart("title", title)
            .addFormDataPart("category", category)
            .addFormDataPart("description", description)
            .addFormDataPart("tuman", tuman)
            .addFormDataPart("mahalla", mahalla)
            .addFormDataPart("addressDetail", addressDetail)
            .addFormDataPart("latitude", latitude.toString())
            .addFormDataPart("longitude", longitude.toString())
            .addFormDataPart("isPublicProblem", isPublicProblem.toString())
            .addFormDataPart("termsAccepted", termsAccepted.toString())

        mediaUris.forEachIndexed { index, uri ->
            val mime = context.contentResolver.getType(uri) ?: "image/jpeg"
            val name = queryFileName(context, uri) ?: "media_$index"
            val bytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
                ?: ByteArray(0)
            builder.addFormDataPart("media", name, bytes.toRequestBody(mime.toMediaTypeOrNull()))
        }

        val req = requestBuilder("/api/reports").post(builder.build()).build()
        val json = executeJson(req)
        parseReport(json.getJSONObject("report"))
    }

    suspend fun hokimAction(reportId: Int, action: String, note: String): ProblemReport {
        val builder = MultipartBody.Builder().setType(MultipartBody.FORM)
            .addFormDataPart("action", action)
            .addFormDataPart("note", note)
        val req = requestBuilder("/api/reports/$reportId/hokim-action").patch(builder.build()).build()
        val json = executeJson(req)
        return parseReport(json.getJSONObject("report"))
    }

    suspend fun residentVerify(reportId: Int, decision: String, note: String): ProblemReport {
        val builder = MultipartBody.Builder().setType(MultipartBody.FORM)
            .addFormDataPart("decision", decision)
            .addFormDataPart("note", note)
        val req = requestBuilder("/api/reports/$reportId/resident-verify").post(builder.build()).build()
        val json = executeJson(req)
        return parseReport(json.getJSONObject("report"))
    }

    suspend fun getTumanMonitoring(): List<MahallaHokimStat> {
        val json = executeJson(requestBuilder("/api/tuman/monitoring").get().build())
        val arr = json.getJSONArray("mahallaHokimlari")
        return (0 until arr.length()).map { i ->
            val o = arr.getJSONObject(i)
            MahallaHokimStat(
                id = o.getInt("id"),
                fullName = o.getString("fullName"),
                email = o.getString("email"),
                phone = o.getString("phone"),
                tuman = o.getString("tuman"),
                mahalla = o.getString("mahalla"),
                totalReports = o.getInt("totalReports"),
                verifiedResolved = o.getInt("verifiedResolved"),
                activePending = o.getInt("activePending"),
                rejectedByResident = o.getInt("rejectedByResident"),
                completionRate = o.getInt("completionRate")
            )
        }
    }

    suspend fun addHokim(
        role: String,
        fullName: String,
        email: String,
        phone: String,
        password: String,
        tuman: String,
        mahalla: String
    ) {
        val payload = JSONObject().apply {
            put("role", role)
            put("fullName", fullName)
            put("email", email)
            put("phone", phone)
            put("password", password)
            put("tuman", tuman)
            put("mahalla", mahalla)
        }
        val req = requestBuilder("/api/admin/hokims")
            .post(payload.toString().toRequestBody("application/json".toMediaType()))
            .build()
        executeJson(req)
    }

    private fun parseUser(u: JSONObject) = UserSession(
        id = u.getInt("id"),
        role = u.getString("role"),
        fullName = u.getString("fullName"),
        phone = u.optString("phone").takeIf { it.isNotBlank() && it != "null" },
        email = u.optString("email").takeIf { it.isNotBlank() && it != "null" },
        tuman = u.optString("tuman").takeIf { it.isNotBlank() && it != "null" },
        mahalla = u.optString("mahalla").takeIf { it.isNotBlank() && it != "null" },
        isSuperAdmin = u.optBoolean("isSuperAdmin", false),
        termsAccepted = u.optBoolean("termsAccepted", false),
        finesCount = u.optInt("finesCount", 0)
    )

    private fun parseReport(r: JSONObject): ProblemReport {
        val mArr = r.optJSONArray("media") ?: JSONArray()
        val media = (0 until mArr.length()).map { i ->
            val m = mArr.getJSONObject(i)
            MediaAttachment(
                id = m.getInt("id"),
                stage = m.getString("stage"),
                mediaType = m.getString("mediaType"),
                url = buildUrl(m.getString("url")),
                originalName = m.getString("originalName")
            )
        }
        return ProblemReport(
            id = r.getInt("id"),
            trackingCode = r.getString("trackingCode"),
            title = r.getString("title"),
            category = r.getString("category"),
            description = r.getString("description"),
            tuman = r.getString("tuman"),
            mahalla = r.getString("mahalla"),
            addressDetail = r.getString("addressDetail"),
            latitude = r.getDouble("latitude"),
            longitude = r.getDouble("longitude"),
            status = r.getString("status"),
            reporterId = r.getInt("reporterId"),
            reporterLabel = r.getString("reporterLabel"),
            reporterPhone = r.optString("reporterPhone").takeIf { it.isNotBlank() && it != "null" },
            reporterEmail = r.optString("reporterEmail").takeIf { it.isNotBlank() && it != "null" },
            hokimNote = r.optString("hokimNote").takeIf { it.isNotBlank() && it != "null" },
            residentVerificationNote = r.optString("residentVerificationNote").takeIf { it.isNotBlank() && it != "null" },
            tumanEscalationNote = r.optString("tumanEscalationNote").takeIf { it.isNotBlank() && it != "null" },
            fineAmountUzs = r.optInt("fineAmountUzs", 0),
            termsAcceptedAt = r.optString("termsAcceptedAt").takeIf { it.isNotBlank() && it != "null" },
            createdAt = r.getString("createdAt"),
            media = media
        )
    }

    private fun queryFileName(context: Context, uri: Uri): String? {
        context.contentResolver.query(uri, null, null, null, null)?.use { cursor ->
            val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
            if (idx >= 0 && cursor.moveToFirst()) {
                return cursor.getString(idx)
            }
        }
        return null
    }
}
