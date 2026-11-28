package uz.shaharnazorati.app.data

data class DistrictInfo(
    val name: String,
    val lat: Double,
    val lng: Double,
    val mahallas: List<String>
)

data class AppMeta(
    val appName: String,
    val slogan: String,
    val fineAmountUzs: Int,
    val termsCheckboxText: String,
    val districts: List<DistrictInfo>,
    val categories: List<String>
)

data class PlatformStats(
    val total: Int,
    val resolved: Int,
    val underReview: Int,
    val awaitingVerification: Int,
    val finesApplied: Int
)

data class UserSession(
    val id: Int,
    val role: String,
    val fullName: String,
    val phone: String?,
    val email: String?,
    val tuman: String?,
    val mahalla: String?,
    val isSuperAdmin: Boolean,
    val termsAccepted: Boolean,
    val finesCount: Int
)

data class MediaAttachment(
    val id: Int,
    val stage: String,
    val mediaType: String,
    val url: String,
    val originalName: String
)

data class ProblemReport(
    val id: Int,
    val trackingCode: String,
    val title: String,
    val category: String,
    val description: String,
    val tuman: String,
    val mahalla: String,
    val addressDetail: String,
    val latitude: Double,
    val longitude: Double,
    val status: String,
    val reporterId: Int,
    val reporterLabel: String,
    val reporterPhone: String?,
    val reporterEmail: String?,
    val hokimNote: String?,
    val residentVerificationNote: String?,
    val tumanEscalationNote: String?,
    val fineAmountUzs: Int,
    val termsAcceptedAt: String?,
    val createdAt: String,
    val media: List<MediaAttachment>
)

data class MahallaHokimStat(
    val id: Int,
    val fullName: String,
    val email: String,
    val phone: String,
    val tuman: String,
    val mahalla: String,
    val totalReports: Int,
    val verifiedResolved: Int,
    val activePending: Int,
    val rejectedByResident: Int,
    val completionRate: Int
)

const val EXACT_TERMS_CHECKBOX_TEXT =
    "Men taqdim etayotgan ma'lumotlarim va fotosuratlarim haqiqatga mos ekanligini tasdiqlayman. Soxta ma'lumotlar, tahrirlangan yoki chalg'ituvchi fotosuratlarni yubormaslik majburiyatini olaman. Shuningdek, platformaning foydalanish shartlari va maxfiylik siyosatiga roziman."

const val TERMS_WARNING_TEXT =
    "Davom etish uchun foydalanish shartlariga rozilik bildirishingiz kerak."

fun statusUzLabel(status: String): String = when (status) {
    "kutilmoqda" -> "Ko'rib chiqilmoqda"
    "jarayonda" -> "Jarayonda (Xodim yuborildi)"
    "aholi_tasdigi_kutilmoqda" -> "Aholi tasdig'i kutilmoqda"
    "hal_qilindi" -> "Hal qilindi (Tasdiqlangan)"
    "rad_etildi_qayta" -> "Aholi rad etdi (Qayta)"
    "shaxsiy_rad_etildi" -> "Shaxsiy muammo (Rad etildi)"
    "yolg_on_jarima" -> "Yolg'on xabar (500 000 so'm jarima)"
    else -> status
}
