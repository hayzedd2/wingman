# Wingman

<!-- shot:start -->
![Index](docs/screenshots/01-index.jpg)

**Quick Suggestions and Answers**

![Quick Suggestions and Answers](docs/screenshots/02-127.jpg)

**Wingman configuration and settings**

![Wingman configuration and settings](docs/screenshots/03-127-2.jpg)

**Privacy first**

![Privacy first](docs/screenshots/04-127-3.jpg)

<!-- shot:end -->

**Wingman** is a free, self-hostable, privacy-first AI companion built as a Chrome Side Panel extension (Manifest V3) to assist with job applications.

It analyzes job postings, references your CV, and generates grounded, factual answers to application questions—without inventing qualifications, tracking your data, or sending your CV to any third-party backend servers.

---

## Core Philosophy

1. **Strictly Grounded Answers**: If a fact (such as visa sponsorship, salary, or remote work) is not explicitly stated in the job posting, Wingman replies with:
   > *"Not mentioned in the posting, check with the company."*
2. **Zero Hallucination of Credentials**: Application drafts and CV matches draw strictly from qualifications in your uploaded CV. It will never invent dates, employers, titles, metrics, or technologies.
3. **Local & Private**: No analytics, no telemetry, no user accounts, and no intermediary servers. Your CV and API keys remain stored locally in `chrome.storage.local`.
4. **Copy-Only Workflow**: Wingman never automatically fills in or submits applications on your behalf. You review and copy every answer.

---

## How It Works

```
                                      +--------------------------+
                                      |    Active Browser Tab    |
                                      |      (Job Posting)       |
                                      +-------------+------------+
                                                    |
                                      captureActiveJob() [JSON-LD / DOM]
                                                    v
+------------------+  parseCvFile()   +-------------+------------+
|  User's CV File  | ---------------> |  Wingman Side Panel UI   |
| (PDF, TXT, MD)   | (local pdf.js)   |  (React 19 + TypeScript) |
+------------------+                  +-------------+------------+
                                                    |
                                             buildMessages()
                                                    |
                                                    v
                                      +-------------+------------+
                                      |   OpenAI-Compatible AI   |
                                      |  (Cloudflare, Groq, etc) |
                                      +--------------------------+
```

### 1. On-Demand Job Page Extraction
When you click **Capture this page** or **Refresh page text**:
* Wingman injects a non-destructive script via `chrome.scripting.executeScript` into the active tab.
* It first searches for structured `JobPosting` schema in `<script type="application/ld+json">`.
* If schema markup is missing, it falls back to heuristic selectors (`main`, `article`, `[class*="job-description"]`, `<h1>`, OpenGraph tags), removes scripts/styles/navigation clutter, and cleans up whitespace.
* It also detects any text you currently have highlighted on the page so you can click **Use as question**.

### 2. Client-Side CV Parsing
* Upload your CV in **PDF**, **.txt**, or **.md** format (up to 15 MB).
* PDFs are parsed entirely in-browser using a bundled `pdfjs-dist` worker. No files are ever sent to an external document-parsing service.
* Parsed text and character counts are cached in `chrome.storage.local`.

### 3. Prompt Construction & Token Budgeting
When you choose a quick suggestion or ask a question:
* Wingman combines the trimmed job posting (up to ~12,000 characters) and trimmed CV (up to ~8,000 characters).
* It wraps them in strict XML blocks (`<job_posting>` and `<cv>`) with a system prompt instructing the model to reject hallucinated claims.
* Responses are streamed or fetched as JSON from the configured provider and capped around ~700 tokens to keep prompts fast and economical.

### 4. Provider Flexibility
Wingman uses an OpenAI-compatible REST interface (`/v1/chat/completions`). Any provider that follows this standard can be plugged in:
* **Cloudflare Workers AI** (Recommended): Private by default, zero data retention, does not train on customer content, and includes a free tier of 10,000 Neurons/day (~25–45 requests/day).
* **Groq**: Extremely fast inference with zero data retention options.
* **Google Gemini API**: Free tier available with a 1M-token context window.
* **OpenRouter / Local (Ollama, LM Studio, vLLM)**: Run against self-hosted endpoints on `localhost`.

---

## Features

* **Quick Messages**: One-click prompts for common application tasks:
  * *Visa sponsorship*: Checks specifically whether work authorization sponsorship or relocation is offered.
  * *Summarise role*: Breaks down key responsibilities, salary, location, and requirements.
  * *Draft answer*: Drafts a concise, natural first-person response to an application prompt using only your CV.
  * *Match CV*: Compares your qualifications with the job's requirements and lists honest gaps.
* **Custom Questions**: Ask custom questions (e.g. *"Does this role require on-call shifts?"* or *"Draft an answer to: Why Northwind Labs?"*).
* **Selected Text as Question**: Highlight any question on an application form and send it directly to Wingman.
* **One-Click Copy**: Instant clipboard copying with feedback.
* **Quick Profile Links**: Save your LinkedIn, GitHub, and portfolio URLs in Settings. Small tabs in the panel copy a saved link in one click (or open it in a new tab).
* **Minimalist Utility UI**: High-density layout without rounded corners or decorative icon clutter.

---

## Installation & Setup

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/hayzedd2/wingman.git
cd wingman
npm install
```

### 2. Build the Extension

```bash
npm run build
```

This compiles the React application and generates the unpacked Chrome extension in `.output/chrome-mv3`.

### 3. Load into Chrome

1. Open Google Chrome and navigate to `chrome://extensions`.
2. Toggle on **Developer mode** in the top-right corner.
3. Click **Load unpacked**.
4. Select the `.output/chrome-mv3` folder inside this project.
   *(On macOS, if the `.output` folder is hidden, press `Cmd + Shift + .` to toggle hidden files, or press `Cmd + Shift + G` and paste the path).*
5. Pin the **Wingman** extension icon in your Chrome toolbar.

---

## Configuration

1. Click the Wingman icon to open the side panel.
2. Click **Settings** in the header.
3. Choose a preset or enter custom provider details:
   * **Preset**: Select *Cloudflare Workers AI* (or Groq, Gemini, OpenRouter, Custom).
   * **Base URL**: If using Cloudflare, replace `<ACCOUNT_ID>` with your Cloudflare Account ID:
     ```text
     https://api.cloudflare.com/client/v4/accounts/<YOUR_ACCOUNT_ID>/ai/v1
     ```
   * **Model**: e.g., `@cf/openai/gpt-oss-120b` (or `openai/gpt-oss-120b` on Groq).
   * **API Key**: Enter your provider API token.
4. Click **Test connection** to verify connectivity, then click **Save settings**.

---

## Development

```bash
# Start WXT dev mode with live reload
npm run dev

# Run Vitest unit tests
npm test

# Type check
npm run compile

# Create production zip bundle
npm run zip
```

---

## Project Structure

```
wingman/
├── entrypoints/
│   ├── background.ts            # Extension service worker (side panel behavior)
│   └── sidepanel/               # Side panel React application
│       ├── App.tsx              # Main state container & view switching
│       ├── components/
│       │   ├── AskPanel.tsx     # Quick messages & custom question input
│       │   ├── AnswerCard.tsx   # Answer output display & copy actions
│       │   ├── CvCard.tsx       # CV upload & file parsing
│       │   ├── JobCard.tsx      # Job extraction preview & selection capture
│       │   ├── PrivacyNotice.tsx# Provider privacy notice
│       │   ├── ProfileLinksBar.tsx # Saved profile links (copy/open tabs)
│       │   ├── SettingsView.tsx # Provider configuration, quick links & testing
│       │   └── ui.tsx           # Base components (Button, Card, Pill, Spinner)
│       └── style.css            # Tailwind CSS 4 theme & layout styles
├── lib/
│   ├── cv.ts                    # PDF/text file parsing helpers
│   ├── errors.ts                # HTTP status handling & exponential backoff
│   ├── extract.ts               # Active tab DOM & JSON-LD extraction
│   ├── links.ts                 # Profile link validation & normalization
│   ├── permissions.ts           # Chrome permission origin matching
│   ├── presets.ts               # AI provider definitions & documentation links
│   ├── prompts.ts               # Strict system prompt & template construction
│   ├── provider.ts              # OpenAI-compatible HTTP client
│   ├── storage.ts               # Typed chrome.storage.local wrapper
│   ├── tokens.ts                # Text sanitization & character budget clipping
│   └── types.ts                 # Core TypeScript interfaces
├── docs/
│   ├── AI_PROVIDER.md           # Research benchmarks on free-tier providers
│   └── PLAN.md                  # Implementation specification
├── wxt.config.ts                # WXT & extension manifest configuration
└── package.json
```

---

## Security & Privacy Notice

* **Local Storage**: Your API key and CV text are stored locally in Chrome's extension storage. Anyone with access to your computer's browser profile can inspect local storage. Wingman is designed for personal, self-hosted use.
* **Third-Party Inference**: When you ask a question, Wingman transmits the extracted job text and trimmed CV text directly from your browser to your chosen AI provider endpoint. Wingman operates with no middleman server.
