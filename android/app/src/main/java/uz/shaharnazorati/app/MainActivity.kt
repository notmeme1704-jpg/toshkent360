package uz.shaharnazorati.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import uz.shaharnazorati.app.data.*
import uz.shaharnazorati.app.ui.components.TermsAndConditionsDialog
import uz.shaharnazorati.app.ui.screens.*
import uz.shaharnazorati.app.ui.theme.NavyPrimary
import uz.shaharnazorati.app.ui.theme.ShaharNazoratiTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            ShaharNazoratiTheme {
                ShaharNazoratiApp()
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ShaharNazoratiApp() {
    val api = remember { ApiClient() }
    val scope = rememberCoroutineScope()

    var currentTab by remember { mutableStateOf("home") }
    var meta by remember { mutableStateOf<AppMeta?>(null) }
    var stats by remember { mutableStateOf(PlatformStats(0, 0, 0, 0, 0)) }
    var reports by remember { mutableStateOf<List<ProblemReport>>(emptyList()) }
    var user by remember { mutableStateOf<UserSession?>(null) }
    var showTermsDialog by remember { mutableStateOf(false) }
    var bannerText by remember { mutableStateOf("") }

    fun refreshAll() {
        scope.launch {
            try {
                meta = api.getMeta()
                stats = api.getStats()
                reports = api.getReports(mine = user?.role == "aholi")
            } catch (_: Exception) {}
        }
    }

    LaunchedEffect(Unit) {
        refreshAll()
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text("Toshkent360", fontWeight = FontWeight.ExtraBold)
                        Text("Har bir muammo e'tiborda.", style = MaterialTheme.typography.labelSmall, color = Color(0xFFBFDBFE))
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = NavyPrimary,
                    titleContentColor = Color.White,
                    actionIconContentColor = Color.White
                ),
                actions = {
                    if (user == null) {
                        TextButton(onClick = { currentTab = "login" }) {
                            Text("Kirish", color = Color.White, fontWeight = FontWeight.Bold)
                        }
                    } else {
                        TextButton(onClick = {
                            api.authToken = ""
                            user = null
                            currentTab = "home"
                            refreshAll()
                        }) {
                            Text("Chiqish", color = Color(0xFFBFDBFE))
                        }
                    }
                }
            )
        },
        floatingActionButton = {
            if (user?.role == "aholi" && currentTab != "submit") {
                FloatingActionButton(
                    onClick = { currentTab = "submit" },
                    containerColor = NavyPrimary,
                    contentColor = Color.White
                ) {
                    Icon(Icons.Default.Add, contentDescription = "Yangi muammo yuborish")
                }
            }
        },
        bottomBar = {
            NavigationBar {
                NavigationBarItem(
                    selected = currentTab == "home",
                    onClick = { currentTab = "home"; refreshAll() },
                    icon = { Icon(Icons.Default.Home, contentDescription = null) },
                    label = { Text("Bosh sahifa") }
                )
                NavigationBarItem(
                    selected = currentTab == "problems",
                    onClick = { currentTab = "problems"; refreshAll() },
                    icon = { Icon(Icons.Default.ListAlt, contentDescription = null) },
                    label = { Text("Muammolar") }
                )
                NavigationBarItem(
                    selected = currentTab == "submit",
                    onClick = { currentTab = "submit" },
                    icon = { Icon(Icons.Default.AddCircle, contentDescription = null) },
                    label = { Text("Yuborish") }
                )
                val isManager = user != null && listOf("tuman_hokimi", "super_admin").contains(user?.role)
                NavigationBarItem(
                    selected = currentTab == if (isManager) "nazorat" else "about",
                    onClick = { currentTab = if (isManager) "nazorat" else "about" },
                    icon = { Icon(if (isManager) Icons.Default.AdminPanelSettings else Icons.Default.Info, contentDescription = null) },
                    label = { Text(if (isManager) "Nazorat" else "Haqimizda") }
                )
            }
        }
    ) { padding ->
        Box(modifier = Modifier.padding(padding).fillMaxSize()) {
            when (currentTab) {
                "home" -> HomeScreen(
                    stats = stats,
                    reports = reports,
                    onGoSubmit = { currentTab = "submit" },
                    onGoProblems = { currentTab = "problems" },
                    onGoAbout = { currentTab = "about" }
                )
                "problems" -> ProblemsListScreen(
                    api = api,
                    user = user,
                    reports = reports,
                    onRefresh = { refreshAll() }
                )
                "submit" -> SubmitReportScreen(
                    api = api,
                    meta = meta,
                    user = user,
                    onGoLogin = { currentTab = "login" },
                    onOpenTerms = { showTermsDialog = true },
                    onSubmitted = { code ->
                        bannerText = "Murojaat yuborildi: $code"
                        refreshAll()
                        currentTab = "problems"
                    }
                )
                "login" -> LoginScreen(
                    api = api,
                    meta = meta,
                    onLoginSuccess = { loggedIn ->
                        user = loggedIn
                        refreshAll()
                        currentTab = "problems"
                    },
                    onOpenTerms = { showTermsDialog = true }
                )
                "nazorat" -> user?.let {
                    TumanAndAdminScreen(api = api, meta = meta, user = it)
                }
                "about" -> Column(modifier = Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Toshkent360 haqida", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = NavyPrimary)
                    Text("Platforma mahalla aholisi va hokimlar o'rtasida jamoat muammolarini hal qilish uchun yaratilgan.")
                    Text("Yolg'on murojaat yuborish 500 000 so'm jarimaga sabab bo'ladi.")
                    TextButton(onClick = { showTermsDialog = true }) {
                        Text("Foydalanish shartlari va maxfiylik siyosati")
                    }
                }
            }
        }
    }

    if (showTermsDialog) {
        TermsAndConditionsDialog(onDismiss = { showTermsDialog = false })
    }
}
