package com.pelakauto.nativeapp

internal fun normalizeSmsSignInPhone(input: String): String? {
    val digits = buildString {
        for (c in input) {
            val n = c.digitToIntOrNull()
            if (n != null) append(n)
            else if (!c.isWhitespace() && c !in "+()-\u200e\u200f") return null
        }
    }
    val national = when {
        digits.length == 14 && digits.startsWith("0098") -> digits.drop(4)
        digits.length == 12 && digits.startsWith("98") -> digits.drop(2)
        digits.length == 11 && digits.startsWith("0") -> digits.drop(1)
        else -> digits
    }
    return national.takeIf { it.matches(Regex("9[0-9]{9}")) }?.let { "+98$it" }
}

internal fun normalizeSmsSignInCode(input: String): String =
    input.mapNotNull { it.digitToIntOrNull() }.take(6).joinToString("")

internal fun supportReportText(body: String, replyEmail: String): String {
    val email = replyEmail.trim()
    val content = body.trim().ifBlank { "تصویر پیوست" }
    if (email.isBlank()) return content.take(3000)
    val signature = "\n\nایمیل پاسخ: $email"
    return content.take(3000 - signature.length) + signature
}
