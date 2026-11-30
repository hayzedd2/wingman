# AI provider research for Wingman

**Research date:** 30 November 2026  
**Scope:** free / very-low-cost text-generation APIs usable by a self-hosted Chrome extension, with a CV + job posting of roughly 6–10K tokens per request.  
**Method:** official pricing, rate-limit, model, and terms pages were checked directly. I did not create accounts or make live API calls. Limits and terms change frequently; re-check before relying on them.

## Bottom line

**Primary: Cloudflare Workers AI** using `@cf/openai/gpt-oss-120b`.

It is the best fit for Wingman because it is genuinely usable on a free plan, has a 128K-token context window, exposes an OpenAI-compatible endpoint, and — unusually for a free tier — promises **zero data retention and no training on Customer Content**. The free allowance is 10,000 Neurons/day, which works out to roughly **25–45 typical Wingman requests per day** depending on prompt and answer length. That is enough for personal job applications.

**Fallback: Google Gemini API free tier** using a current Flash model such as `gemini-3.8-flash`.

It is more generous and has excellent quality, a 1M-token context, explicit support for Nigeria, and an OpenAI-compatible endpoint. The catch is serious: Google’s own terms say free-tier content is used to improve its products, may be reviewed by humans, and explicitly warns against submitting personal information to unpaid services. A CV is personal information. Use Gemini only if you accept that trade-off.

**Privacy-preserving emergency fallback: Groq** using `openai/gpt-oss-120b`. Groq does not train on prompts by default and offers zero-data-retention controls, but its current free tier has only **8K tokens per minute**, which is tight for a 6–10K-token request.

---

## What changed versus the starting leads

The third-party numbers in the brief are mostly out of date or incomplete. The official pages show:

| Lead | What the official pages actually say (30 Nov 2026) |
|---|---|
| Gemini free tier: ~5 RPM / 20 RPD on newer Flash | Google no longer publishes a single fixed free-tier table. Exact RPM/RPD/TPM are shown per project in AI Studio and vary by model. The 5 RPM / 20 RPD figure could not be confirmed from official docs. |
| Groq free tier: ~30 RPM / 14,400 RPD | 30 RPM is still listed, but the current free plan is **1,000 RPD**, **8K TPM**, and **200K TPD** for `openai/gpt-oss-120b`. The 14,400 figure is not the current free text-generation limit. |
| Cerebras free tier: ~30 RPM / 1M tokens/day | There is **no permanently free tier**. New accounts get a **$5 trial credit that expires after 30 days**, and a verified payment method is required. Free-trial limits vary by model. |
| OpenRouter `:free` models: ~20 RPM / 200 RPD | 20 RPM is correct. The free daily cap is **50 RPD** for accounts that have purchased less than $10 of credits, or **1,000 RPD** once at least $10 has been purchased. |
| Mistral free tier: ~1 request/sec | Mistral’s current Free plan **does not include API access**. API keys and API use require billing/pay-as-you-go. |
| GitHub Models | **Retired on 30 July 2026.** The playground, model catalog, inference API, and BYOK are gone. |

These changes are the main reason the ranking below differs from the leads.

---

## Ranking

### 1. Cloudflare Workers AI — recommended primary

**Why it wins:** free, private by default, enough context, OpenAI-compatible, and a daily allowance that is realistic for one person applying to jobs.

| Criterion | Finding |
|---|---|
| Free right now, no card | Yes. Workers AI is included in the Workers Free plan; 10,000 Neurons/day. A paid Workers plan is optional. |
| Nigeria | No Nigeria exclusion found. Cloudflare sign-up is global. **Not independently tested from a Nigerian network**; verify account creation when you set it up. |
| Context | `@cf/openai/gpt-oss-120b` has a **128,000-token** context window. |
| Quality | GPT-OSS 120B is a strong general model for extraction, summarisation, and professional writing. Good enough for Wingman’s short, grounded answers. |
| Data policy | **Zero data retention** for standard inference, and **Cloudflare does not use Customer Content to train AI models**. This is the best privacy posture of the free options reviewed. |
| Stability | Reasonably stable, but model catalog and pricing do change. The pricing page was last updated 18 Nov 2026, and Cloudflare is actively adding/removing models. `gpt-oss-120b` is current and not in the paid-only list. |
| OpenAI-compatible | Yes, `/v1/chat/completions`; base URL is account-specific. |

**Free-tier maths.** Cloudflare bills in Neurons. For `@cf/openai/gpt-oss-120b`, the published rates are 31,818 Neurons per 1M input tokens and 68,182 Neurons per 1M output tokens.

- 10,000 Neurons/day ≈ 314K input tokens/day, or ≈ 147K output tokens/day.
- A request with 6K input + 500 output ≈ 225 Neurons → **~44 requests/day**.
- A request with 8K input + 700 output ≈ 302 Neurons → **~33 requests/day**.
- A request with 10K input + 800 output ≈ 373 Neurons → **~27 requests/day**.

That is a good fit for personal use. If you need more requests, `@cf/openai/gpt-oss-20b` is cheaper per token and still has a 128K context, at some cost in answer quality.

**Wingman settings**

- Base URL: `https://api.cloudflare.com/client/v4/accounts/<ACCOUNT_ID>/ai/v1`
- Model: `@cf/openai/gpt-oss-120b`
- API key: a Cloudflare API token with Workers AI permission

**Caveats**

- The base URL includes your Cloudflare account ID. That is fine for a locally stored personal tool, but it makes the setting slightly less “just a base URL” than other providers.
- 10,000 Neurons/day is a real cap. It will not support heavy daily use or multiple users.
- Model names are Cloudflare-specific (`@cf/...`), so switching providers still means changing the model string as well as the base URL.

**Evidence**

- Pricing and free allocation: <https://developers.cloudflare.com/workers-ai/platform/pricing/>
- Rate limits: <https://developers.cloudflare.com/workers-ai/platform/limits/>
- Data usage / no training: <https://developers.cloudflare.com/workers-ai/platform/data-usage/>
- GPT-OSS 120B model card and context: <https://developers.cloudflare.com/workers-ai/models/gpt-oss-120b/>
- OpenAI-compatible endpoint: <https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/>
- Workers Free plan: <https://developers.cloudflare.com/workers/platform/pricing/>

---

### 2. Google Gemini API free tier — recommended fallback, with a privacy warning

**Why it is the fallback:** it is the most generous and highest-quality free option, and Nigeria is explicitly supported. It is not the primary because its free-tier data policy conflicts with sending a CV.

| Criterion | Finding |
|---|---|
| Free right now, no card | Yes. The Gemini API has a free tier with free input/output tokens on several Flash models. No billing account is needed for the free tier, though some projects may require verification. |
| Nigeria | **Yes.** Nigeria is explicitly listed in Google’s available-regions page. |
| Context | Current Gemini 3/4 models have 1M-token context windows. Far more than enough. |
| Quality | Excellent for factual extraction and professional writing. Likely the strongest of the free options. |
| Data policy | **Bad for a CV.** Google’s Unpaid Services terms say it uses submitted content and generated responses to improve products and ML technologies, and that human reviewers may read/annotate/process API input and output. The same terms say: “Do not submit sensitive, confidential, or personal information to the Unpaid Services.” |
| Stability | Model names and free limits change often. Google’s pricing page already shows 2.5 models being deprecated/routed to newer models. Exact free limits are account-specific and shown in AI Studio. |
| OpenAI-compatible | Yes, via `https://generativelanguage.googleapis.com/v1beta/openai/`. |

**Exact free-tier limits.** Google’s official rate-limit page explains the dimensions (RPM, input TPM, RPD) but does not publish a fixed free-tier table; it says limits vary by model and project and must be viewed in AI Studio. The widely repeated “5 RPM / 20 RPD” figure is therefore **not officially confirmed**. Treat the live AI Studio limit as authoritative.

**Wingman settings**

- Base URL: `https://generativelanguage.googleapis.com/v1beta/openai/`
- Model: a current free Flash model, e.g. `gemini-3.8-flash`; `gemini-3.5-flash-lite` if you need a lighter/cheaper model
- API key: from Google AI Studio

**Privacy note for the README and settings UI.** Wingman should show a clear warning before the first Gemini request: “Google’s free tier may use this request, including your CV, to improve its products and may have it reviewed by humans. Use Cloudflare Workers AI or another no-training provider if that is not acceptable.”

**Evidence**

- Pricing / free tier: <https://ai.google.dev/gemini-api/docs/pricing>
- Rate limits: <https://ai.google.dev/gemini-api/docs/rate-limits>
- Unpaid-services data use: <https://ai.google.dev/gemini-api/terms>
- Available regions (includes Nigeria): <https://ai.google.dev/gemini-api/docs/available-regions>
- OpenAI compatibility: <https://ai.google.dev/gemini-api/docs/openai>
- Models and context: <https://ai.google.dev/gemini-api/docs/models>

> Note: OpenRouter’s provider-policy table currently summarises Google AI Studio as “does not train”. Google’s own Unpaid Services terms say the opposite for free-tier content. For Wingman, Google’s terms are the authoritative source.

---

### 3. Groq — privacy-friendly, but the free token-per-minute cap is tight

| Criterion | Finding |
|---|---|
| Free right now, no card | Yes. Free plan; no card required. |
| Nigeria | Not officially documented in the pages reviewed. No Nigeria-specific block was found, but **not tested from Nigeria**. |
| Context | `openai/gpt-oss-120b` has a 131,072-token context window. |
| Quality | Same GPT-OSS 120B model as Cloudflare; strong. Groq’s speed is excellent. |
| Data policy | Good. By default Groq does not retain inference requests; it offers a Zero Data Retention setting. It may temporarily log for abuse/reliability (up to 30 days) unless ZDR is enabled. |
| Stability | Model IDs are stable, but the free plan has changed substantially. Current free limits are much lower than the numbers in the brief. |
| OpenAI-compatible | Yes, `https://api.groq.com/openai/v1`. |

**The problem:** the free plan’s **8K TPM** applies to the whole request. A 6–10K-token prompt can hit the limit before any output is generated. Wingman would need aggressive trimming to roughly 5–6K tokens, and even then you may be limited to about one request per minute. The 1,000 RPD / 200K TPD caps are less of an issue for personal use.

**Verdict:** good privacy and speed, but fragile for the stated 6–10K-token workload. Keep as an emergency fallback or for short prompts, not the default.

**Evidence**

- Rate limits: <https://console.groq.com/docs/rate-limits>
- Data handling: <https://console.groq.com/docs/your-data>
- OpenAI compatibility: <https://console.groq.com/docs/openai>
- Models/context: <https://console.groq.com/docs/models>

---

### 4. OpenRouter `:free` models — flexible, but variable privacy and availability

| Criterion | Finding |
|---|---|
| Free right now, no card | Yes, with a free account. 25+ free models. |
| Nigeria | No Nigeria-specific block found; sign-up is normally email/OAuth. **Not tested from Nigeria.** |
| Context | Model-dependent. Many current free models have 32K–128K context; check the individual model. |
| Quality | Highly variable. Some free models are strong; others are small or heavily quantised. Free model availability rotates. |
| Data policy | **Provider-dependent.** OpenRouter lets you opt out of providers that train, but free models may have fewer eligible providers. Free variants are more likely to route to providers that retain/train. Check each model and provider. |
| Stability | Low. Free model IDs, providers, and daily caps change frequently. |
| OpenAI-compatible | Yes, `https://openrouter.ai/api/v1`. |

**Limits:** 20 RPM; **50 RPD** for accounts with less than $10 of all-time credit purchases; **1,000 RPD** after at least $10 purchased. The 200 RPD figure in the brief is not current.

**Verdict:** a useful escape hatch if Cloudflare is down or you want to try a different model. Not a good primary because privacy and model identity are not stable.

**Evidence**

- Pricing / free plan limits: <https://openrouter.ai/pricing>
- API limits (20 RPM, 50/1,000 RPD): <https://openrouter.ai/docs/api-reference/limits>
- Provider logging and training policies: <https://openrouter.ai/docs/guides/privacy/provider-logging>

---

### 5. NVIDIA NIM — free to prototype, but not suitable for a CV

| Criterion | Finding |
|---|---|
| Free right now, no card | Yes, for prototyping. Up to 40 RPM for most models, no per-token billing. Account verification required. |
| Nigeria | No Nigeria-specific block found; NVIDIA account terms include US export-control restrictions. **Not tested from Nigeria.** |
| Context | Model-dependent; e.g. Llama 3.3 70B has 131K context. |
| Quality | Good, depending on model. |
| Data policy | **Unsuitable.** NVIDIA’s API Trial Terms say it may collect User Content and Generated Content to improve NVIDIA products and services, including AI models. The terms also say not to upload personal data unless expressly permitted. |
| Stability | Trial endpoints can be deprecated. The Llama 3.3 70B free endpoint is already marked “Deprecated”. |
| OpenAI-compatible | Yes, `https://integrate.api.nvidia.com/v1`. |

**Verdict:** technically capable and free, but the terms explicitly discourage personal data and allow training. That is the wrong fit for a CV. Also not intended for production; fine for a personal prototype only if you accept the data terms.

**Evidence**

- Pricing / free tier FAQ: <https://build.nvidia.com/pricing>
- API Trial Terms (data use, no personal data, no production): <https://assets.ngc.nvidia.com/products/api-catalog/legal/NVIDIA%20API%20Trial%20Terms%20of%20Service.pdf>
- Example model card (131K context; free endpoint deprecated): <https://build.nvidia.com/meta/llama-3_3-70b-instruct>

---

### 6. Cerebras — not actually free

- New accounts get **$5 in trial credits** after adding a **verified payment method**.
- Credits **expire after 30 days**.
- There is **no permanently free tier**.
- Free-trial limits: `gpt-oss-120b` 5 RPM / 30K uncached TPM / 1M TPD; `qwen-3.8-27b` 300 RPM / 150K uncached TPM but no daily cap.
- OpenAI-compatible: yes, but this does not matter for v1 because of the card requirement and expiry.

**Verdict:** excluded. The “free tier” in the lead is a time-limited trial, not a sustainable free option for a self-hosted tool.

**Evidence**

- Rate limits and FAQ: <https://inference-docs.cerebras.ai/support/rate-limits>
- Pricing: <https://www.cerebras.ai/pricing>

---

### 7. Mistral — no free API access

Mistral’s current Free plan is for its apps (Vibe/Studio), not the API. The official docs say: “Free mode includes a monthly usage budget for trying Vibe and Studio. It doesn’t include API access. Creating API keys and using the API require billing activation and pay-as-you-go.”

**Verdict:** excluded for v1.

**Evidence**

- Usage and limits: <https://docs.mistral.ai/admin/billing-usage/usage-limits/>
- Pricing: <https://mistral.ai/pricing>

---

### 8. GitHub Models — retired

GitHub Models was fully retired on **30 July 2026**. The playground, model catalog, inference API, and BYOK are no longer available.

**Verdict:** excluded.

**Evidence:** <https://docs.github.com/en/github-models>

---

## Comparison table

| Provider | Free now? | Card? | Nigeria | Context | Quality | Free-tier data policy | OpenAI-compatible | Stability | Rank |
|---|---|---|---|---|---|---|---|---|---|
| Cloudflare Workers AI | 10K Neurons/day | No | Likely; not tested | 128K | Good | Zero retention; no training | Yes | Good | **1** |
| Google Gemini free | Yes, account-specific limits | No | **Yes, official** | 1M | Excellent | Used to improve products; human review; do not submit personal data | Yes | Medium | **2** |
| Groq | 1K RPD, 8K TPM | No | Not documented; not tested | 131K | Good | No training; ZDR available | Yes | Medium | **3** |
| OpenRouter free | 50 RPD (1K after $10) | No | Not documented; not tested | Model-dependent | Variable | Provider-dependent; free models may train | Yes | Low | **4** |
| NVIDIA NIM | 40 RPM, trial | No | Not documented; not tested | Model-dependent | Good | May train; no personal data | Yes | Low (deprecations) | **5** |
| Cerebras | $5 / 30 days only | **Yes** | Card may be a barrier | Model-dependent | Good | Trial; not evaluated further | Yes | Low | — |
| Mistral | No API on Free | Billing required | N/A | N/A | N/A | N/A | Yes | N/A | — |
| GitHub Models | Retired | N/A | N/A | N/A | N/A | N/A | N/A | N/A | — |

---

## Recommendation for Wingman

**Default to Cloudflare Workers AI.** It is the only option that is simultaneously free, no-card, large-context, OpenAI-compatible, and private enough to send a CV to.

**Offer Google Gemini as a preset fallback.** Label it clearly as “more generous, but Google may train on and review free-tier requests.” Do not make it the silent default.

**Keep Groq as a third preset** for users who prioritise privacy and speed over long prompts. Warn that the 8K TPM free cap may cause 429s on long job postings.

**Do not ship a Cerebras, Mistral, or GitHub Models preset.** They are not viable free options for v1.

### Provider settings to pre-fill

| Preset | Base URL | Model | Key source |
|---|---|---|---|
| Cloudflare Workers AI | `https://api.cloudflare.com/client/v4/accounts/<ACCOUNT_ID>/ai/v1` | `@cf/openai/gpt-oss-120b` | Cloudflare API token |
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai/` | `gemini-3.8-flash` | Google AI Studio |
| Groq | `https://api.groq.com/openai/v1` | `openai/gpt-oss-120b` | Groq Console |
| OpenRouter | `https://openrouter.ai/api/v1` | a current `:free` model | OpenRouter key |

The settings page should still allow any OpenAI-compatible base URL, model, and key. The presets are convenience only; nothing should be hard-coded to one vendor.

---

## Open questions / things I could not verify

1. **Cloudflare from Nigeria.** No official Nigeria exclusion was found, but I did not create a Cloudflare account from a Nigerian network. This is the main unverified assumption in the primary recommendation.
2. **Gemini’s exact free limits.** Google no longer publishes a fixed free-tier table. The live limit is shown in AI Studio and may differ by model and project. The 5 RPM / 20 RPD claim is unverified.
3. **Groq and OpenRouter from Nigeria.** No official country list was found in the pages reviewed. Both are widely used internationally, but sign-up/phone-verification behaviour from Nigeria was not tested.
4. **Quality rankings are model-class judgements, not measured benchmarks.** I did not run a blind evaluation of each provider on job-posting questions. Wingman should include a small prompt-evaluation script or manual test set before finalising defaults.
5. **Free-tier terms can change without notice.** The research reflects 30 November 2026. The settings UI should link to the current provider terms and show the research date.
