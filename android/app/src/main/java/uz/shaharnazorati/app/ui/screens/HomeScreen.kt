package uz.shaharnazorati.app.ui.screens

import android.annotation.SuppressLint
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import uz.shaharnazorati.app.data.PlatformStats
import uz.shaharnazorati.app.data.ProblemReport
import uz.shaharnazorati.app.ui.theme.*

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun HomeScreen(
    stats: PlatformStats,
    reports: List<ProblemReport>,
    onGoSubmit: () -> Unit,
    onGoProblems: () -> Unit,
    onGoAbout: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
    ) {
        // Official Navy Hero Section
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(NavyPrimary)
                .padding(20.dp)
        ) {
            Text(
                text = "TOSHKENT SHAHAR JAMOATCHILIK NAZORATI",
                color = Color(0xFF93C5FD),
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold
            )
            Spacer(Modifier.height(6.dp))
            Text(
                text = "SHAHAR NAZORATI",
                color = Color.White,
                fontSize = 26.sp,
                fontWeight = FontWeight.ExtraBold
            )
            Text(
                text = "Har bir muammo e'tiborda.",
                color = Color(0xFFBFDBFE),
                fontSize = 15.sp,
                fontWeight = FontWeight.SemiBold
            )
            Spacer(Modifier.height(10.dp))
            Text(
                text = "Mahallangizdagi jamoat muammolarini foto va video bilan yuboring. Mahalla hokimi muammoni hal qiladi, aholi esa bajarilgan ishni tasdiqlaydi.",
                color = Color(0xFFE2E8F0),
                fontSize = 14.sp
            )
            Spacer(Modifier.height(14.dp))
            Button(
                onClick = onGoSubmit,
                modifier = Modifier.fillMaxWidth().height(50.dp),
                colors = ButtonDefaults.buttonColors(containerColor = BlueAccent),
                shape = RoundedCornerShape(8.dp)
            ) {
                Text("Muammo haqida xabar berish", fontWeight = FontWeight.Bold, fontSize = 16.sp)
            }
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    onClick = onGoProblems,
                    modifier = Modifier.weight(1f),
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = Color.White)
                ) {
                    Text("Muammolar")
                }
                OutlinedButton(
                    onClick = onGoAbout,
                    modifier = Modifier.weight(1f),
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = Color.White)
                ) {
                    Text("Biz haqimizda")
                }
            }
        }

        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            // Statistics Cards
            Text(
                text = "Jonli statistika",
                fontSize = 18.sp,
                fontWeight = FontWeight.Bold,
                color = NavyPrimary
            )
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                StatCard("Jami murojaatlar", stats.total.toString(), LightBlueBg, Modifier.weight(1f))
                StatCard("Hal qilingan", stats.resolved.toString(), Color(0xFFE6F6F4), Modifier.weight(1f))
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                StatCard("Ko'rib chiqilmoqda", stats.underReview.toString(), LightBlueTint, Modifier.weight(1f))
                StatCard("Aholi tasdig'ida", stats.awaitingVerification.toString(), Color(0xFFFEF3C7), Modifier.weight(1f))
            }

            // How It Works
            Text(
                text = "Platforma qanday ishlaydi?",
                fontSize = 18.sp,
                fontWeight = FontWeight.Bold,
                color = NavyPrimary
            )
            StepItem("1. Aholi xabar yuboradi", "Telefon, SMS kod, pochta va mahallani tasdiqlab jamoat muammosini rasm/video bilan yuboring.")
            StepItem("2. Mahalla hokimi hal qiladi", "Hokim manzil va telefon raqamingizni ko'rib, joyiga mas'ul guruh yuboradi.")
            StepItem("3. Aholi ishni tasdiqlaydi", "Muammo amalda hal etilganini fuqaro tasdiqlagach, murojaat yopiladi.")

            // Public Tashkent Map via WebView + Leaflet
            Text(
                text = "Toshkent shahri muammolari xaritasi",
                fontSize = 18.sp,
                fontWeight = FontWeight.Bold,
                color = NavyPrimary
            )
            Card(
                shape = RoundedCornerShape(10.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                modifier = Modifier.fillMaxWidth().height(260.dp)
            ) {
                val markersJs = reports.joinToString(",") { r ->
                    val safeTitle = r.title.replace("'", "\\'")
                    val safeMahalla = r.mahalla.replace("'", "\\'")
                    "L.circleMarker([${r.latitude},${r.longitude}],{radius:8,fillColor:'#1d5fa7',color:'#fff',weight:2,fillOpacity:0.9}).addTo(map).bindPopup('<b>${r.trackingCode}</b><br>$safeTitle<br>$safeMahalla')"
                }
                val html = """
                    <!DOCTYPE html><html><head>
                    <meta name='viewport' content='width=device-width,initial-scale=1'>
                    <link rel='stylesheet' href='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'/>
                    <script src='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'></script>
                    <style>html,body,#map{margin:0;height:100%;width:100%}</style>
                    </head><body><div id='map'></div><script>
                    var map=L.map('map').setView([41.3111,69.2797],11);
                    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(map);
                    $markersJs
                    </script></body></html>
                """.trimIndent()
                AndroidView(
                    factory = { ctx ->
                        WebView(ctx).apply {
                            settings.javaScriptEnabled = true
                            webViewClient = WebViewClient()
                            loadDataWithBaseURL("https://unpkg.com", html, "text/html", "UTF-8", null)
                        }
                    },
                    modifier = Modifier.fillMaxSize()
                )
            }
        }
    }
}

@Composable
private fun StatCard(label: String, value: String, bg: Color, modifier: Modifier) {
    Card(
        modifier = modifier,
        colors = CardDefaults.cardColors(containerColor = bg),
        shape = RoundedCornerShape(8.dp)
    ) {
        Column(modifier = Modifier.padding(12.dp)) {
            Text(label, fontSize = 12.sp, color = Color(0xFF475569), fontWeight = FontWeight.Medium)
            Spacer(Modifier.height(4.dp))
            Text(value, fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, color = NavyPrimary)
        }
    }
}

@Composable
private fun StepItem(title: String, desc: String) {
    Card(
        colors = CardDefaults.cardColors(containerColor = Color.White),
        shape = RoundedCornerShape(8.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(12.dp)) {
            Text(title, fontWeight = FontWeight.Bold, color = NavyPrimary, fontSize = 14.sp)
            Spacer(Modifier.height(2.dp))
            Text(desc, fontSize = 13.sp, color = Color(0xFF475569))
        }
    }
}
