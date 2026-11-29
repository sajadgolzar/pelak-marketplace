package com.pelakauto.nativeapp

/** Select the existing server review RPC; never bypass the owner's review state. */
internal fun listingFormReviewAction(
    status: String?, review: String?, submitted: Boolean, deadlineMillis: Long?, nowMillis: Long
): String? = when {
    status == null -> "submit"
    status != "draft" -> null
    review == "needs_revision" && deadlineMillis != null && deadlineMillis > nowMillis -> "resubmit"
    review == null && !submitted -> "submit"
    else -> null
}
