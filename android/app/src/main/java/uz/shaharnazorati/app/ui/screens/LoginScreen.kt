package uz.shaharnazorati.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import uz.shaharnazorati.app.data.*
import uz.shaharnazorati.app.ui.theme.*

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LoginScreen(
    api: ApiClient,
    meta: AppMeta?,
    onLoginSuccess: (UserSession) -> Unit,
    onOpenTerms: () -> Unit
) {
    val scope = rememberCoroutineScope()
    var selectedTab by remember { mutableIntStateOf(0) } // 0 = Aholi, 1 = Hokim

    // Aholi fields
    var fullName by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("+998") }
    var otpCode by remember { mutableStateOf("") }
    var demoOtpHint by remember { mutableStateOf("") }
    val districts = meta?.districts.orEmpty()
    var selectedTuman by remember(districts) { mutableStateOf(districts.firstOrNull()?.name.orEmpty()) }
    val mahallas = districts.firstOrNull { it.name == selectedTuman }?.mahallas.orEmpty()
    var selectedMahalla by remember(selectedTuman, mahallas) { mutableStateOf(mahallas.firstOrNull().orEmpty()) }
    var tumanExpanded by remember { mutableStateOf(false) }
    var mahallaExpanded by remember { mutableStateOf(false) }
    var termsChecked by remember { mutableStateOf(false) }

    // Hokim fields
    var hokimEmail by remember { mutableStateOf("") }
    var hokimPassword by remember { mutableStateOf("") }
    var hokimPhone by remember { mutableStateOf("+998") }
    var hokimOtp by remember { mutableStateOf("") }
    var hokimDemoOtp by remember { mutableStateOf("") }
    val isRootEmail = hokimEmail.trim().equals("notmeme1704@gmail.com", ignoreCase = true) ||
        hokimEmail.trim().equals("abcdef123@gmail.com", ignoreCase = true)

    var errorMessage by remember { mutableStateOf("") }
    var isLoading by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Tizimga kirish", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = NavyPrimary)
        Text("Aholi yoki Hokim sifatida kirish turini tanlang", fontSize = 13.sp, color = Color(0xFF475569))

        TabRow(selectedTabIndex = selectedTab) {
            Tab(selected = selectedTab == 0, onClick = { selectedTab = 0; errorMessage = "" }, text = { Text("Aholi (Fuqaro)") })
            Tab(selected = selectedTab == 1, onClick = { selectedTab = 1; errorMessage = "" }, text = { Text("Hokim") })
        }

        if (selectedTab == 0) {
            OutlinedTextField(value = fullName, onValueChange = { fullName = it }, label = { Text("Ism va familiya") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Elektron pochta") }, modifier = Modifier.fillMaxWidth())

            ExposedDropdownMenuBox(expanded = tumanExpanded, onExpandedChange = { tumanExpanded = it }) {
                OutlinedTextField(
                    value = selectedTuman,
                    onValueChange = {},
                    readOnly = true,
                    label = { Text("Yashash tumani") },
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
                    label = { Text("Yashash mahallasi") },
                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = mahallaExpanded) },
                    modifier = Modifier.menuAnchor().fillMaxWidth()
                )
                ExposedDropdownMenu(expanded = mahallaExpanded, onDismissRequest = { mahallaExpanded = false }) {
                    mahallas.forEach { m ->
                        DropdownMenuItem(text = { Text(m) }, onClick = { selectedMahalla = m; mahallaExpanded = false })
                    }
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(value = phone, onValueChange = { phone = it }, label = { Text("Telefon raqami") }, modifier = Modifier.weight(1f))
                Button(onClick = {
                    scope.launch {
                        errorMessage = ""
                        try {
                            val code = api.requestOtp("aholi", phone)
                            demoOtpHint = if (code.isNotBlank()) "Demo SMS kod: $code" else "SMS tasdiqlash kodi telefoningizga yuborildi."
                        } catch (e: Exception) {
                            errorMessage = e.message ?: "Xatolik"
                        }
                    }
                }) { Text("SMS kod") }
            }

            if (demoOtpHint.isNotBlank()) {
                Text(demoOtpHint, color = SuccessTeal, fontWeight = FontWeight.Bold, fontSize = 13.sp)
            }

            OutlinedTextField(value = otpCode, onValueChange = { otpCode = it }, label = { Text("SMS tasdiqlash kodi") }, modifier = Modifier.fillMaxWidth())

            // Mandatory Terms Checkbox
            Row(verticalAlignment = Alignment.Top) {
                Checkbox(checked = termsChecked, onCheckedChange = { termsChecked = it })
                Column {
                    Text(
                        text = EXACT_TERMS_CHECKBOX_TEXT,
                        fontSize = 12.sp
                    )
                    TextButton(onClick = onOpenTerms, contentPadding = PaddingValues(0.dp)) {
                        Text("Foydalanish shartlari va maxfiylik siyosati", fontWeight = FontWeight.Bold)
                    }
                }
            }

            if (!termsChecked) {
                Text(TERMS_WARNING_TEXT, color = DangerRed, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
            }

            if (errorMessage.isNotBlank()) {
                Text(errorMessage, color = DangerRed, fontWeight = FontWeight.Bold, fontSize = 13.sp)
            }

            Button(
                onClick = {
                    scope.launch {
                        isLoading = true
                        errorMessage = ""
                        try {
                            val user = api.aholiLogin(fullName, email, phone, otpCode, selectedTuman, selectedMahalla, termsChecked)
                            onLoginSuccess(user)
                        } catch (e: Exception) {
                            errorMessage = e.message ?: "Kirishda xatolik"
                        } finally {
                            isLoading = false
                        }
                    }
                },
                enabled = termsChecked && !isLoading,
                modifier = Modifier.fillMaxWidth().height(48.dp)
            ) {
                Text("Aholi sifatida kirish")
            }
        } else {
            Card(colors = CardDefaults.cardColors(containerColor = LightBlueBg)) {
                Text(
                    text = "Hokimlar mustaqil ro'yxatdan o'ta olmaydi. Faqat Bosh nazoratchi tomonidan qo'shilgan hokimlar kirishi mumkin.",
                    modifier = Modifier.padding(12.dp),
                    fontSize = 13.sp,
                    color = NavyPrimary
                )
            }

            OutlinedTextField(value = hokimEmail, onValueChange = { hokimEmail = it }, label = { Text("Hokim elektron pochtasi") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(
                value = hokimPassword,
                onValueChange = { hokimPassword = it },
                label = { Text("Parol") },
                visualTransformation = PasswordVisualTransformation(),
                modifier = Modifier.fillMaxWidth()
            )

            if (isRootEmail) {
                Text(
                    text = "Pochta aniqlandi — to'g'ri parol bilan telefon raqamisiz avtomatik kiriladi.",
                    color = SuccessTeal,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 13.sp
                )
            } else {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(value = hokimPhone, onValueChange = { hokimPhone = it }, label = { Text("Biriktirilgan telefon") }, modifier = Modifier.weight(1f))
                    Button(onClick = {
                        scope.launch {
                            errorMessage = ""
                            try {
                                val code = api.requestOtp("hokim", hokimPhone, hokimEmail, hokimPassword)
                                hokimDemoOtp = if (code.isNotBlank()) "Hokim SMS kod: $code" else "SMS tasdiqlash kodi telefoningizga yuborildi."
                            } catch (e: Exception) {
                                errorMessage = e.message ?: "Xatolik"
                            }
                        }
                    }) { Text("SMS kod") }
                }
                if (hokimDemoOtp.isNotBlank()) {
                    Text(hokimDemoOtp, color = SuccessTeal, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                }
                OutlinedTextField(value = hokimOtp, onValueChange = { hokimOtp = it }, label = { Text("SMS tasdiqlash kodi") }, modifier = Modifier.fillMaxWidth())
            }

            if (errorMessage.isNotBlank()) {
                Text(errorMessage, color = DangerRed, fontWeight = FontWeight.Bold, fontSize = 13.sp)
            }

            Button(
                onClick = {
                    scope.launch {
                        isLoading = true
                        errorMessage = ""
                        try {
                            val user = api.hokimLogin(hokimEmail, hokimPassword, hokimPhone, hokimOtp)
                            onLoginSuccess(user)
                        } catch (e: Exception) {
                            errorMessage = e.message ?: "Kirish rad etildi"
                        } finally {
                            isLoading = false
                        }
                    }
                },
                enabled = !isLoading,
                modifier = Modifier.fillMaxWidth().height(48.dp)
            ) {
                Text("Hokim kabinetiga kirish")
            }
        }
    }
}
