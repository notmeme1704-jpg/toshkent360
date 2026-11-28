package uz.shaharnazorati.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import kotlinx.coroutines.launch
import uz.shaharnazorati.app.data.*
import uz.shaharnazorati.app.ui.theme.*

@Composable
fun ProblemsListScreen(
    api: ApiClient,
    user: UserSession?,
    reports: List<ProblemReport>,
    onRefresh: () -> Unit
) {
    val scope = rememberCoroutineScope()
    var activeReport by remember { mutableStateOf<ProblemReport?>(null) }
    var actionNote by remember { mutableStateOf("") }
    var msg by remember { mutableStateOf("") }

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text(
                    if (user?.role == "aholi") "Mening murojaatlarim" else "Mahalla muammolari",
                    fontSize = 20.sp,
                    fontWeight = FontWeight.Bold,
                    color = NavyPrimary
                )
                TextButton(onClick = onRefresh) { Text("Yangilash") }
            }
            if (msg.isNotBlank()) {
                Text(msg, color = SuccessTeal, fontWeight = FontWeight.Bold, fontSize = 13.sp)
            }
        }

        items(reports) { r ->
            Card(
                colors = CardDefaults.cardColors(containerColor = Color.White),
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        Text(r.trackingCode, fontWeight = FontWeight.Bold, color = BlueAccent, fontSize = 12.sp)
                        Text(statusUzLabel(r.status), fontWeight = FontWeight.Bold, color = NavyPrimary, fontSize = 12.sp)
                    }
                    Text(r.title, fontWeight = FontWeight.Bold, fontSize = 16.sp, color = NavyPrimary)
                    Text("${r.tuman}, ${r.mahalla} — ${r.addressDetail}", fontSize = 13.sp, color = Color(0xFF475569))
                    Text(r.description, fontSize = 13.sp)

                    if (r.reporterPhone != null) {
                        Card(colors = CardDefaults.cardColors(containerColor = LightBlueBg)) {
                            Text(
                                text = "Aholi: ${r.reporterLabel} | Tel: ${r.reporterPhone}",
                                modifier = Modifier.padding(8.dp),
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = NavyPrimary
                            )
                        }
                    }

                    val images = r.media.filter { it.mediaType == "image" }
                    if (images.isNotEmpty()) {
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(images) { m ->
                                AsyncImage(
                                    model = m.url,
                                    contentDescription = m.originalName,
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier.size(120.dp, 85.dp)
                                )
                            }
                        }
                    }

                    val isHokim = user != null && listOf("mahalla_hokimi", "tuman_hokimi", "super_admin").contains(user.role)
                    val canVerify = r.status == "aholi_tasdigi_kutilmoqda" && user?.role == "aholi" &&
                        (r.reporterId == user.id || user.mahalla == r.mahalla)

                    if (isHokim || canVerify) {
                        Button(onClick = { activeReport = r; actionNote = "" }) {
                            Text(if (isHokim) "Hokim amallari" else "Bajarilgan ishni tasdiqlash")
                        }
                    }
                }
            }
        }
    }

    activeReport?.let { rep ->
        val isHokim = user != null && listOf("mahalla_hokimi", "tuman_hokimi", "super_admin").contains(user.role)
        AlertDialog(
            onDismissRequest = { activeReport = null },
            title = { Text("${rep.trackingCode} — Boshqaruv") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = actionNote,
                        onValueChange = { actionNote = it },
                        label = { Text("Izoh") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (isHokim) {
                        Button(onClick = {
                            scope.launch {
                                api.hokimAction(rep.id, "in_progress", actionNote)
                                activeReport = null
                                msg = "Jarayonga olindi."
                                onRefresh()
                            }
                        }, modifier = Modifier.fillMaxWidth()) { Text("Jarayonga olish") }
                        Button(onClick = {
                            scope.launch {
                                api.hokimAction(rep.id, "mark_solved", actionNote)
                                activeReport = null
                                msg = "Hal qilindi — Aholi tasdig'iga yuborildi."
                                onRefresh()
                            }
                        }, modifier = Modifier.fillMaxWidth()) { Text("Hal qilindi (Aholi tasdig'iga)") }
                    } else {
                        Button(onClick = {
                            scope.launch {
                                api.residentVerify(rep.id, "approve", actionNote)
                                activeReport = null
                                msg = "Muammo hal qilingani tasdiqlandi!"
                                onRefresh()
                            }
                        }, modifier = Modifier.fillMaxWidth()) { Text("Tasdiqlayman, hal qilindi") }
                        Button(
                            onClick = {
                                scope.launch {
                                    api.residentVerify(rep.id, "reject", actionNote)
                                    activeReport = null
                                    msg = "Rad etildi — qayta ko'rib chiqishga yuborildi."
                                    onRefresh()
                                }
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = DangerRed),
                            modifier = Modifier.fillMaxWidth()
                        ) { Text("Rad etaman, hal qilinmagan") }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { activeReport = null }) { Text("Yopish") }
            }
        )
    }
}

@Composable
fun TumanAndAdminScreen(
    api: ApiClient,
    meta: AppMeta?,
    user: UserSession
) {
    val scope = rememberCoroutineScope()
    var stats by remember { mutableStateOf<List<MahallaHokimStat>>(emptyList()) }
    var statusMessage by remember { mutableStateOf("") }

    var newRole by remember { mutableStateOf("mahalla_hokimi") }
    var newName by remember { mutableStateOf("") }
    var newEmail by remember { mutableStateOf("") }
    var newPhone by remember { mutableStateOf("+998") }
    var newPassword by remember { mutableStateOf("") }
    val firstDistrict = meta?.districts?.firstOrNull()
    var newTuman by remember(meta) { mutableStateOf(firstDistrict?.name.orEmpty()) }
    var newMahalla by remember(meta) { mutableStateOf(firstDistrict?.mahallas?.firstOrNull().orEmpty()) }

    LaunchedEffect(Unit) {
        try {
            stats = api.getTumanMonitoring()
        } catch (_: Exception) {}
    }

    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Tuman hokimi nazorati", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = NavyPrimary)
        stats.forEach { h ->
            Card(colors = CardDefaults.cardColors(containerColor = Color.White), modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(12.dp)) {
                    Text("${h.fullName} — ${h.mahalla}", fontWeight = FontWeight.Bold, color = NavyPrimary)
                    Text("${h.tuman} | Tel: ${h.phone}", fontSize = 12.sp, color = Color(0xFF475569))
                    Text("Jami: ${h.totalReports} | Tasdiqlangan: ${h.verifiedResolved} | Samaradorlik: ${h.completionRate}%", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                }
            }
        }

        if (user.isSuperAdmin && user.email.equals("notmeme1704@gmail.com", ignoreCase = true)) {
            HorizontalDivider()
            Text("Yangi hokim qo'shish (Faqat Bosh nazoratchi)", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = NavyPrimary)
            OutlinedTextField(value = newName, onValueChange = { newName = it }, label = { Text("Hokim F.I.Sh.") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(value = newEmail, onValueChange = { newEmail = it }, label = { Text("Elektron pochta") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(value = newPhone, onValueChange = { newPhone = it }, label = { Text("Telefon raqami") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(value = newPassword, onValueChange = { newPassword = it }, label = { Text("Parol") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(value = newTuman, onValueChange = { newTuman = it }, label = { Text("Tuman") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(value = newMahalla, onValueChange = { newMahalla = it }, label = { Text("Mahalla") }, modifier = Modifier.fillMaxWidth())
            if (statusMessage.isNotBlank()) {
                Text(statusMessage, color = BlueAccent, fontWeight = FontWeight.Bold)
            }
            Button(onClick = {
                scope.launch {
                    try {
                        api.addHokim(newRole, newName, newEmail, newPhone, newPassword, newTuman, newMahalla)
                        statusMessage = "Yangi hokim muvaffaqiyatli qo'shildi."
                        stats = api.getTumanMonitoring()
                    } catch (e: Exception) {
                        statusMessage = e.message ?: "Xatolik"
                    }
                }
            }, modifier = Modifier.fillMaxWidth()) {
                Text("Hokimni qo'shish")
            }
        }
    }
}
