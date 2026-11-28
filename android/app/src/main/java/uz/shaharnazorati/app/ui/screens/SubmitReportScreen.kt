package uz.shaharnazorati.app.ui.screens

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import kotlinx.coroutines.launch
import uz.shaharnazorati.app.data.*
import uz.shaharnazorati.app.ui.theme.*

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SubmitReportScreen(
    api: ApiClient,
    meta: AppMeta?,
    user: UserSession?,
    onGoLogin: () -> Unit,
    onOpenTerms: () -> Unit,
    onSubmitted: (String) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    if (user == null) {
        Column(
            modifier = Modifier.fillMaxSize().padding(20.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text("Xabar yuborish uchun tizimga kiring", fontSize = 19.sp, fontWeight = FontWeight.Bold, color = NavyPrimary)
            Spacer(Modifier.height(8.dp))
            Text("Aholi telefon raqami, SMS kod va mahalla tasdig'i talab etiladi.", color = Color(0xFF475569))
            Spacer(Modifier.height(14.dp))
            Button(onClick = onGoLogin) {
                Text("Aholi sifatida kirish")
            }
        }
        return
    }

    var title by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var addressDetail by remember { mutableStateOf("") }
    val categories = meta?.categories.orEmpty()
    var selectedCategory by remember(categories) { mutableStateOf(categories.firstOrNull().orEmpty()) }
    var catExpanded by remember { mutableStateOf(false) }

    val districts = meta?.districts.orEmpty()
    var selectedTuman by remember(districts) { mutableStateOf(user.tuman ?: districts.firstOrNull()?.name.orEmpty()) }
    val currentDistrict = districts.firstOrNull { it.name == selectedTuman }
    val mahallas = currentDistrict?.mahallas.orEmpty()
    var selectedMahalla by remember(selectedTuman, mahallas) {
        mutableStateOf(
            if (user.mahalla != null && mahallas.contains(user.mahalla)) user.mahalla
            else mahallas.firstOrNull().orEmpty()
        )
    }
    var tumanExpanded by remember { mutableStateOf(false) }
    var mahallaExpanded by remember { mutableStateOf(false) }

    var isPublicOnly by remember { mutableStateOf(true) }
    var termsAccepted by remember { mutableStateOf(false) } // Mandatory unchecked by default!
    var selectedMedia by remember { mutableStateOf<List<Uri>>(emptyList()) }
    var errorMsg by remember { mutableStateOf("") }
    var submitting by remember { mutableStateOf(false) }

    val mediaPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetMultipleContents()
    ) { uris ->
        if (uris.isNotEmpty()) {
            selectedMedia = (selectedMedia + uris).distinct().take(10)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Jamoat muammosi haqida xabar berish", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = NavyPrimary)

        OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Muammo sarlavhasi") }, modifier = Modifier.fillMaxWidth())

        ExposedDropdownMenuBox(expanded = catExpanded, onExpandedChange = { catExpanded = it }) {
            OutlinedTextField(
                value = selectedCategory,
                onValueChange = {},
                readOnly = true,
                label = { Text("Muammo toifasi") },
                trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = catExpanded) },
                modifier = Modifier.menuAnchor().fillMaxWidth()
            )
            ExposedDropdownMenu(expanded = catExpanded, onDismissRequest = { catExpanded = false }) {
                categories.forEach { c ->
                    DropdownMenuItem(text = { Text(c) }, onClick = { selectedCategory = c; catExpanded = false })
                }
            }
        }

        ExposedDropdownMenuBox(expanded = tumanExpanded, onExpandedChange = { tumanExpanded = it }) {
            OutlinedTextField(
                value = selectedTuman,
                onValueChange = {},
                readOnly = true,
                label = { Text("Tuman") },
                trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = tumanExpanded) },
                modifier = Modifier.menuAnchor().fillMaxWidth()
            )
            ExposedDropdownMenu(expanded = tumanExpanded, onDismissRequest = { tumanExpanded = false }) {
                districts.forEach { d ->
                    DropdownMenuItem(text = { Text(d.name) }, onClick = { selectedTuman = d.name; tumanExpanded = false })
                }
            }
        }

        ExposedDropdownMenuBox(expanded = mahallaExpanded, onExpandedChange = { mahallaExpanded = it }) {
            OutlinedTextField(
                value = selectedMahalla,
                onValueChange = {},
                readOnly = true,
                label = { Text("Mahalla") },
                trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = mahallaExpanded) },
                modifier = Modifier.menuAnchor().fillMaxWidth()
            )
            ExposedDropdownMenu(expanded = mahallaExpanded, onDismissRequest = { mahallaExpanded = false }) {
                mahallas.forEach { m ->
                    DropdownMenuItem(text = { Text(m) }, onClick = { selectedMahalla = m; mahallaExpanded = false })
                }
            }
        }

        OutlinedTextField(value = addressDetail, onValueChange = { addressDetail = it }, label = { Text("Aniq manzil va mo'ljal") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = description, onValueChange = { description = it }, label = { Text("Muammo tafsiloti") }, minLines = 3, modifier = Modifier.fillMaxWidth())

        Row(verticalAlignment = Alignment.CenterVertically) {
            Checkbox(checked = isPublicOnly, onCheckedChange = { isPublicOnly = it })
            Text("Faqat jamoat muammosi (shaxsiy masala emas)", fontSize = 13.sp)
        }

        // Multiple photos & videos picker
        OutlinedButton(onClick = { mediaPicker.launch("*/*") }, modifier = Modifier.fillMaxWidth()) {
            Text("Sifatli fotosurat va video tanlash (${selectedMedia.size} ta tanlandi)")
        }

        if (selectedMedia.isNotEmpty()) {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(selectedMedia) { uri ->
                    Card(shape = RoundedCornerShape(8.dp), modifier = Modifier.size(110.dp)) {
                        AsyncImage(
                            model = uri,
                            contentDescription = "Yuklangan media",
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxSize()
                        )
                    }
                }
            }
        }

        // MANDATORY TERMS & CONDITIONS (EXACT REQUIREMENT)
        Card(
            colors = CardDefaults.cardColors(containerColor = LightBlueTint),
            shape = RoundedCornerShape(8.dp)
        ) {
            Column(modifier = Modifier.padding(12.dp)) {
                Row(verticalAlignment = Alignment.Top) {
                    Checkbox(checked = termsAccepted, onCheckedChange = { termsAccepted = it })
                    Text(EXACT_TERMS_CHECKBOX_TEXT, fontSize = 12.sp)
                }
                TextButton(onClick = onOpenTerms) {
                    Text("Foydalanish shartlari va maxfiylik siyosati", fontWeight = FontWeight.Bold)
                }
                if (!termsAccepted) {
                    Text(
                        text = TERMS_WARNING_TEXT,
                        color = DangerRed,
                        fontWeight = FontWeight.Bold,
                        fontSize = 13.sp
                    )
                }
            }
        }

        if (errorMsg.isNotBlank()) {
            Text(errorMsg, color = DangerRed, fontWeight = FontWeight.Bold, fontSize = 13.sp)
        }

        Button(
            onClick = {
                scope.launch {
                    submitting = true
                    errorMsg = ""
                    try {
                        val lat = currentDistrict?.lat ?: 41.2995
                        val lng = currentDistrict?.lng ?: 69.2401
                        val created = api.submitReport(
                            context = context,
                            title = title,
                            category = selectedCategory,
                            description = description,
                            tuman = selectedTuman,
                            mahalla = selectedMahalla,
                            addressDetail = addressDetail,
                            latitude = lat,
                            longitude = lng,
                            isPublicProblem = isPublicOnly,
                            termsAccepted = termsAccepted,
                            mediaUris = selectedMedia
                        )
                        termsAccepted = false
                        selectedMedia = emptyList()
                        onSubmitted(created.trackingCode)
                    } catch (e: Exception) {
                        errorMsg = e.message ?: "Yuborishda xatolik"
                    } finally {
                        submitting = false
                    }
                }
            },
            enabled = termsAccepted && !submitting,
            modifier = Modifier.fillMaxWidth().height(50.dp)
        ) {
            Text("Muammoni yuborish", fontWeight = FontWeight.Bold)
        }
    }
}
