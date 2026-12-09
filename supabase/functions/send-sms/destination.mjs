// Read only after the caller has verified the Supabase webhook signature.
export function signedSmsDestination(event) {
  const sms = event.sms;
  if (sms && Object.hasOwn(sms, "phone")) {
    // Invalid explicit destinations must not fall through to the old phone.
    return typeof sms.phone === "string" ? sms.phone : "";
  }
  // Old sign-in payloads used user.phone only. An older payload with a pending
  // new phone is ambiguous; never send that OTP to either guessed recipient.
  if (event.user?.new_phone) return "";
  return typeof event.user?.phone === "string" ? event.user.phone : "";
}
