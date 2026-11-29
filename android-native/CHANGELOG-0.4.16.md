# 0.4.16 — direct review submission

Adds separate submit/resubmit and save-only controls in the last form step. Shares existing draft/photo upload and reconciliation; only calls existing review RPCs after all selected photos are attached. A missing photo blocks direct submission. On ambiguous submission response checks owner state before showing success; otherwise preserves saved draft and advises owner to check status. No backend changes. Image preview failures remain a separate issue. Prior icon and app ID retained.
