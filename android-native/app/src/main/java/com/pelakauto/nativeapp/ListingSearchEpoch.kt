package com.pelakauto.nativeapp

/** Identifies one search even if the user later returns to identical inputs. */
internal class ListingSearchEpoch {
    var current: Any = Any()
        private set

    fun begin(): Any = Any().also { current = it }
    fun isCurrent(token: Any): Boolean = current === token
}
