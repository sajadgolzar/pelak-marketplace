package com.pelakauto.nativeapp

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.async
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import org.json.JSONObject
import org.junit.Rule
import org.junit.Test

class NativeSocialBarRegressionTest {
    @get:Rule val compose = createComposeRule()
    private val session = PelakSession("fixture", "viewer", "fixture@example.invalid", "refresh", Long.MAX_VALUE)
    private val listing = Car("fixture", "seller", "آگهی نمونه", "Toyota", "Camry", "", 2020,
        1000, "1000", false, "IRR", "ایران", "رشت", "", "ready", "published", emptyList(), "")

    private fun stats(likes: Int, dislikes: Int, myVote: Int = 0, owner: Boolean = false) =
        JSONObject().put("likes", likes).put("dislikes", dislikes).put("my_vote", myVote)
            .put("comments", 2).put("is_owner", owner)

    @Test fun feedHidesZeroShowsLatinCountAndUpdatesBeforeNetwork() {
        val voteGate = CompletableDeferred<Unit>()
        var written = 0
        var commentsOpened = false
        val state = NativeSocialState(PelakApi()) { action, data, _ ->
            when (action) {
                "stats" -> if (voteGate.isCompleted) stats(12, 0, 1) else stats(11, 0)
                "vote" -> {
                    check(data.optInt("vote") == 1)
                    written++
                    voteGate.await()
                    JSONObject().put("vote", 1)
                }
                else -> error(action)
            }
        }.apply { enabled = true }
        compose.setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                MaterialTheme {
                    Box(Modifier.width(320.dp)) {
                        NativeFeedCard(listing, session, false, false, false, {}, state, {},
                            { commentsOpened = true }, {})
                    }
                }
            }
        }
        compose.onNodeWithText("11", useUnmergedTree = true).assertIsDisplayed()
        compose.onNodeWithText("2", useUnmergedTree = true).assertIsDisplayed()
        for (zero in listOf("0", "۰", "–", "۱۱")) {
            compose.onNodeWithText(zero, useUnmergedTree = true).assertDoesNotExist()
        }
        compose.onNodeWithContentDescription("لایک").performClick().assertIsSelected().assertIsNotEnabled()
        compose.onNodeWithText("12", useUnmergedTree = true).assertIsDisplayed()
        compose.onNodeWithContentDescription("دیدگاه‌ها").performClick()
        compose.runOnIdle {
            check(commentsOpened && written == 1 && !voteGate.isCompleted)
            voteGate.complete(Unit)
        }
        compose.onNodeWithContentDescription("لایک").assertIsSelected().assertIsEnabled()
        compose.onNodeWithText("12", useUnmergedTree = true).assertIsDisplayed()
    }

    @Test fun staleReadsAndDuplicateTapsCannotOverwriteVoteAndRejectedSwitchRollsBack() = runBlocking {
        withTimeout(5_000) {
            val staleStarted = CompletableDeferred<Unit>()
            val stale = CompletableDeferred<JSONObject>()
            val sent = CompletableDeferred<Unit>()
            val ack = CompletableDeferred<JSONObject>()
            var read = 0
            var writes = 0
            val state = NativeSocialState(PelakApi()) { action, data, user ->
                check(user?.userId == session.userId)
                when (action) {
                    "stats" -> when (++read) {
                        1 -> stats(11, 1, -1)
                        2 -> { staleStarted.complete(Unit); stale.await() }
                        3 -> stats(21, 0, 1)
                        else -> error("extra read")
                    }
                    "vote" -> {
                        writes++
                        if (writes == 1) {
                            check(data.optInt("vote") == 1)
                            sent.complete(Unit)
                            ack.await()
                        } else {
                            check(data.optInt("vote") == -1)
                            error("offline")
                        }
                    }
                    else -> error(action)
                }
            }.apply { enabled = true }
            val id = listing.id
            state.refresh(id, session)
            val oldRead = async { state.refresh(id, session) }
            staleStarted.await()
            val active = async { state.vote(id, 1, session) }
            sent.await()
            check(state.votePending(id))
            check(state.stats[id]?.optInt("likes") == 12 && state.stats[id]?.optInt("dislikes") == 0)
            state.vote(id, -1, session)
            stale.complete(stats(500, 300, -1))
            oldRead.await()
            check(writes == 1 && state.stats[id]?.optInt("my_vote") == 1)
            check(state.stats[id]?.optInt("likes") == 12)
            ack.complete(JSONObject().put("vote", 1))
            active.await()
            check(!state.votePending(id) && state.stats[id]?.optInt("likes") == 21)
            check(runCatching { state.vote(id, -1, session) }.isFailure)
            check(!state.votePending(id) && state.stats[id]?.optInt("likes") == 21)
            check(state.stats[id]?.optInt("my_vote") == 1 && state.stats[id]?.optInt("dislikes") == 0)
        }
    }

}
