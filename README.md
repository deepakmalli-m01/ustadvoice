# UstadVoice — Voice-First Assistant for Independent Two-Wheeler Mechanics

**UstadVoice** is a mobile-first, hands-free job card, WhatsApp estimate, spare-parts ordering, and UPI billing prototype built for India's independent two-wheeler mechanics. Mechanics working with oil- and grease-covered hands speak natural Hindi/Hinglish into a budget Bluetooth earbud to log repairs, order parts, and bill customers without touching their screen.

## Quick Start (Docker — One Command, Zero API Keys Required)

```bash
docker compose up --build
```

Open **http://localhost:3000** in your browser (Chrome/Edge recommended for live microphone Web Speech API; built-in **Simulate Voice** drawer works in every browser).

- **No `.env` file or secret API keys required.** The app starts immediately using its built-in Hinglish workshop NLP engine (`public/nlp.js`) and Web Speech API.
- Optional cloud keys are documented in `.env.example`.

## Local Run (Without Docker)

```bash
npm start
# Runs at http://localhost:3000
```

## Key Prototype Features

1. **Hinglish & Indian Workshop NLP (`public/nlp.js`):** Understands Indian workshop slang (`dispad`, `clach taar`, `mobiloil`, `chain spocket`, `shocker`) and Hindi number phrases (`dhai sau` = 250, `saade chaar sau` = 450, `dedh sau` = 150).
2. **End-to-End Voice Flow:**
   - **Intake & Estimate:** Creates job card + simulated WhatsApp estimate with customer one-tap approve.
   - **Mid-Repair & Parts Order:** Updates job card + sends WhatsApp parts order to local vendor (`Sharma Auto`).
   - **Final Billing + UPI:** 3-second *"Ruko"* cancel guardrail before sending itemized bill + mock UPI link.
   - **Voice Edit, Undo & Daily Earnings:** `"Nahi, oil 450 nahi 500 karo"`, `"Last entry undo karo"`, `"Aaj ka total kitna hua?"`.
3. **Workshop Guardrails:**
   - **Roadside Noise Gate:** Rejects <70% confidence transcriptions instead of saving bad guesses.
   - **Multi-Vehicle Disambiguation:** Asks *"Kaunsi Activa—Ramesh ji 4321 ya Suresh ji 8810?"* when ambiguous.
   - **Missing-Price Defaults:** Suggests Indian catalog defaults before saving.
   - **Offline Queue:** Toggle Offline mode to test local amber `Queued` persistence and automatic sync on reconnect.
