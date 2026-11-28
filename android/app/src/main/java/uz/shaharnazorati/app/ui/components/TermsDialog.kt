package uz.shaharnazorati.app.ui.components

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp

@Composable
fun TermsAndConditionsDialog(onDismiss: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Text(
                text = "Foydalanish shartlari va maxfiylik siyosati",
                fontWeight = FontWeight.Bold
            )
        },
        text = {
            Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                Text("1. Jamoat muammolari qoidasi", fontWeight = FontWeight.Bold)
                Text("SHAHAR NAZORATI faqat umumiy jamoat muammolarini (yo'l, yoritish, chiqindi, suv, bog' va bekatlar) hal qiladi. Shaxsiy nizolar qabul qilinmaydi.")
                Spacer(Modifier.height(10.dp))
                Text("2. Yolg'on xabar uchun 500 000 so'm jarima", fontWeight = FontWeight.Bold)
                Text("Taqdim etilgan ma'lumotlar, fotosurat va videolar haqiqatga mos bo'lishi shart. Soxta yoki tahrirlangan ma'lumot yuborgan fuqarolarga tasdiqlangan telefon raqami orqali 500 000 so'm jarima qo'llaniladi.")
                Spacer(Modifier.height(10.dp))
                Text("3. Aholi tasdig'i va maxfiylik", fontWeight = FontWeight.Bold)
                Text("Hokim muammoni hal qilgach, aholi bajarilgan ishni tasdiqlaydi. Telefon raqamingiz faqat mas'ul hokimlarga ko'rinadi va rozilik sanasi bazada saqlanadi.")
            }
        },
        confirmButton = {
            Button(onClick = onDismiss) {
                Text("Tushundim va yopish")
            }
        }
    )
}
