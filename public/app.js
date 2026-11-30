(function () {
  const STORAGE_KEY = 'ustadvoice_state_v1';
  const THEME_KEY = 'ustadvoice_theme_v1';

  const DEFAULT_SEED = {
    jobs: [
      {
        id: 'job-ramesh-4321',
        bikeModel: 'Honda Activa',
        plate: 'MH-12-4321',
        customerName: 'Ramesh ji',
        items: [
          { name: 'Front Brake Pad', price: 250 },
          { name: 'Engine Oil', price: 450 },
          { name: 'Labour Charges', price: 300 }
        ],
        status: 'Estimate Sent',
        queued: false,
        createdAt: new Date(Date.now() - 45 * 60 * 1000).toISOString()
      },
      {
        id: 'job-suresh-8810',
        bikeModel: 'Honda Activa',
        plate: 'MH-12-8810',
        customerName: 'Suresh ji',
        items: [
          { name: 'General Servicing', price: 350 },
          { name: 'Air Filter', price: 190 }
        ],
        status: 'Approved',
        queued: false,
        createdAt: new Date(Date.now() - 25 * 60 * 1000).toISOString()
      }
    ],
    outbox: [
      {
        id: 'wa-seed-1',
        type: 'estimate',
        jobId: 'job-ramesh-4321',
        recipient: 'Ramesh ji (Customer)',
        body: '🔧 UstadVoice Estimate — Honda Activa (MH-12-4321)\n• Front Brake Pad: ₹250\n• Engine Oil: ₹450\n• Labour Charges: ₹300\nTotal: ₹1,000\nReply APPROVE to start work.',
        approved: false,
        queued: false,
        createdAt: new Date(Date.now() - 44 * 60 * 1000).toISOString()
      }
    ],
    undoStack: []
  };

  let state = loadState();
  let isOffline = false;
  let highNoiseMode = false;
  let soundEnabled = true;
  let continuousMode = false;
  let pendingState = null;
  let pendingBillTimer = null;
  let pendingBillJobId = null;
  let recognition = null;
  let isListening = false;

  const el = {
    enginePill: document.getElementById('enginePill'),
    offlineToggle: document.getElementById('offlineToggle'),
    noiseToggle: document.getElementById('noiseToggle'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    muteBtn: document.getElementById('muteBtn'),
    voiceBanner: document.getElementById('voiceBanner'),
    stateBadge: document.getElementById('stateBadge'),
    confidenceText: document.getElementById('confidenceText'),
    heardLine: document.getElementById('heardLine'),
    replyLine: document.getElementById('replyLine'),
    cancelGuardrail: document.getElementById('cancelGuardrail'),
    cancelText: document.getElementById('cancelText'),
    cancelActionBtn: document.getElementById('cancelActionBtn'),
    jobsList: document.getElementById('jobsList'),
    waList: document.getElementById('waList'),
    billedList: document.getElementById('billedList'),
    jobsCount: document.getElementById('jobsCount'),
    waCount: document.getElementById('waCount'),
    kpiRevenue: document.getElementById('kpiRevenue'),
    kpiBilled: document.getElementById('kpiBilled'),
    kpiPipeline: document.getElementById('kpiPipeline'),
    kpiQueued: document.getElementById('kpiQueued'),
    micBtn: document.getElementById('micBtn'),
    micLabel: document.getElementById('micLabel'),
    toggleSimBtn: document.getElementById('toggleSimBtn'),
    closeSimBtn: document.getElementById('closeSimBtn'),
    simDrawer: document.getElementById('simDrawer'),
    simForm: document.getElementById('simForm'),
    simInput: document.getElementById('simInput'),
    wakeToggleBtn: document.getElementById('wakeToggleBtn'),
    resetDemoBtn: document.getElementById('resetDemoBtn')
  };

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch (_) {}
    return JSON.parse(JSON.stringify(DEFAULT_SEED));
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function pushUndo(description) {
    state.undoStack = state.undoStack || [];
    state.undoStack.push({
      description,
      jobs: JSON.parse(JSON.stringify(state.jobs)),
      outbox: JSON.parse(JSON.stringify(state.outbox))
    });
    if (state.undoStack.length > 10) state.undoStack.shift();
  }

  function jobTotal(job) {
    return job.items.reduce((sum, item) => sum + (Number(item.price) || 0), 0);
  }

  function formatINR(num) {
    return '₹' + Number(num || 0).toLocaleString('en-IN');
  }

  function applyTheme(theme) {
    const resolved = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = resolved;
    if (el.themeToggleBtn) {
      el.themeToggleBtn.textContent = resolved === 'dark' ? 'Light' : 'Dark';
    }
    try {
      localStorage.setItem(THEME_KEY, resolved);
    } catch (_) {}
  }

  function loadInitialTheme() {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch (_) {}
    return 'light';
  }

  function setVoiceUIState(mode) {
    const labelMap = {
      idle: { badge: 'IDLE', mic: 'TAP TO SPEAK' },
      listening: { badge: 'LISTENING', mic: 'LISTENING…' },
      processing: { badge: 'PROCESSING', mic: 'THINKING…' },
      speaking: { badge: 'SPEAKING', mic: 'SPEAKING…' }
    };
    const cfg = labelMap[mode] || labelMap.idle;
    if (el.voiceBanner) {
      el.voiceBanner.className = `voice-banner state-${mode}`;
    }
    el.stateBadge.className = `state-badge state-${mode}`;
    el.stateBadge.textContent = cfg.badge;
    el.micBtn.className = `mic-btn state-${mode}`;
    el.micLabel.textContent = cfg.mic;
  }

  function speakReply(text) {
    el.replyLine.textContent = text;
    if (!soundEnabled || !('speechSynthesis' in window)) {
      setVoiceUIState('idle');
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'hi-IN';
      utter.rate = 1.04;
      const voices = window.speechSynthesis.getVoices() || [];
      const indianVoice = voices.find(v => /hi-IN|en-IN/i.test(v.lang));
      if (indianVoice) utter.voice = indianVoice;

      utter.onstart = () => setVoiceUIState('speaking');
      utter.onend = () => {
        setVoiceUIState('idle');
        if (continuousMode) startListening();
      };
      utter.onerror = () => setVoiceUIState('idle');
      window.speechSynthesis.speak(utter);
    } catch (_) {
      setVoiceUIState('idle');
    }
  }

  function addOutboxMessage(msg) {
    state.outbox.unshift({
      id: 'wa-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      queued: isOffline,
      createdAt: new Date().toISOString(),
      ...msg
    });
  }

  function flushOfflineQueue() {
    let flushed = 0;
    state.jobs.forEach(j => {
      if (j.queued) {
        j.queued = false;
        flushed++;
      }
    });
    state.outbox.forEach(m => {
      if (m.queued) {
        m.queued = false;
        flushed++;
      }
    });
    if (flushed > 0) {
      saveState();
      renderAll();
      speakReply(`Network aa gaya. ${flushed} queued updates WhatsApp par bhej diye.`);
    }
  }

  function startBillCountdown(job) {
    clearBillCountdown();
    pendingBillJobId = job.id;
    const total = jobTotal(job);
    let secs = 3;
    el.cancelGuardrail.classList.remove('hidden');
    el.cancelText.textContent = `${job.customerName} (${job.plate}) bill ${formatINR(total)} — sending in ${secs}s… Bolo "Ruko"`;

    speakReply(`${job.customerName} ka total ${total} rupaye. 3 second mein bill bhej raha hoon, rokna ho toh Ruko bolo.`);

    pendingBillTimer = setInterval(() => {
      secs -= 1;
      if (secs > 0) {
        el.cancelText.textContent = `${job.customerName} (${job.plate}) bill ${formatINR(total)} — sending in ${secs}s… Bolo "Ruko"`;
      } else {
        finalizeBill(pendingBillJobId);
        clearBillCountdown();
      }
    }, 1000);
  }

  function clearBillCountdown() {
    if (pendingBillTimer) {
      clearInterval(pendingBillTimer);
      pendingBillTimer = null;
    }
    pendingBillJobId = null;
    el.cancelGuardrail.classList.add('hidden');
  }

  function finalizeBill(jobId) {
    const job = state.jobs.find(j => j.id === jobId);
    if (!job) return;
    pushUndo('Final bill ' + job.plate);
    job.status = 'Billed';
    job.queued = isOffline;
    const total = jobTotal(job);
    const itemsText = job.items.map(i => `• ${i.name}: ${formatINR(i.price)}`).join('\n');
    const upiLink = `upi://pay?pa=ustadgarage@upi&pn=UstadVoiceGarage&am=${total}&tn=Bill-${job.plate}`;

    addOutboxMessage({
      type: 'bill',
      jobId: job.id,
      recipient: `${job.customerName} (Customer)`,
      body: `✅ Final Invoice — ${job.bikeModel} (${job.plate})\n${itemsText}\nGrand Total: ${formatINR(total)}`,
      upiLink
    });

    saveState();
    renderAll();

    if (isOffline) {
      speakReply(`Network nahi hai, ${job.customerName} ka ${total} rupaye ka bill save ho gaya—online hote hi bhej dunga.`);
    } else {
      speakReply(`Final bill ${total} rupaye UPI link ke saath ${job.customerName} ko bhej diya.`);
    }
  }

  function applyAddPartsToJob(job, parts, vendor) {
    const missingPricePart = parts.find(p => p.price === null);
    if (missingPricePart) {
      pendingState = {
        type: 'confirm_price',
        jobId: job.id,
        part: missingPricePart,
        remainingParts: parts.filter(p => p !== missingPricePart),
        vendor
      };
      speakReply(`${missingPricePart.name} ${missingPricePart.defaultPrice} rupaye rakhun? Haan ya sahi rate bolo.`);
      return;
    }

    pushUndo(`Add parts to ${job.plate}`);
    parts.forEach(p => {
      job.items.push({ name: p.name, price: p.price });
    });
    if (isOffline) job.queued = true;

    const newTotal = jobTotal(job);
    const replyParts = parts.map(p => `${p.name} ${p.price}`).join(', ');

    if (vendor) {
      const partNames = parts.map(p => p.name).join(', ');
      addOutboxMessage({
        type: 'vendor',
        jobId: job.id,
        recipient: `${vendor} (Parts Vendor)`,
        body: `📦 Spare Parts Order — Ustad Garage\nPlease send 1x ${partNames} for ${job.bikeModel} (${job.plate}).`
      });
    }

    saveState();
    renderAll();

    if (isOffline) {
      speakReply(`Network nahi hai, ${replyParts} save ho gaya, total ${newTotal}—online hote hi bhej dunga.`);
    } else if (vendor) {
      speakReply(`${replyParts} add ho gaya, naya total ${newTotal}. ${vendor} ko order bhej diya.`);
    } else {
      speakReply(`${replyParts} add ho gaya, ${job.customerName} ka naya total ${newTotal}.`);
    }
  }

  function handleVoiceInput(transcript, confidence = 0.94) {
    setVoiceUIState('processing');
    el.heardLine.textContent = `Heard: "${transcript}"`;

    const effectiveConfidence = highNoiseMode ? Math.min(confidence, 0.58) : confidence;
    el.confidenceText.textContent = `Confidence: ${Math.round(effectiveConfidence * 100)}%`;

    if (effectiveConfidence < 0.7) {
      speakReply('Shor zyada hai, sirf bike number aur kaam dobara bolo.');
      return;
    }

    const parsed = window.UstadNLP.parseCommand(transcript, state.jobs, pendingState);

    if (parsed.intent === 'cancel') {
      if (pendingBillTimer) {
        clearBillCountdown();
        speakReply('Theek hai, final bill rok diya.');
      } else {
        pendingState = null;
        speakReply('Cancel kar diya. Agla kaam bolo.');
      }
      return;
    }

    if (parsed.intent === 'confirm_price' && pendingState && pendingState.type === 'confirm_price') {
      const job = state.jobs.find(j => j.id === pendingState.jobId);
      const chosenPrice = parsed.customPrice || pendingState.part.defaultPrice;
      const resolvedParts = [
        { name: pendingState.part.name, price: chosenPrice },
        ...pendingState.remainingParts.map(p => ({ name: p.name, price: p.price || p.defaultPrice }))
      ];
      const vendor = pendingState.vendor;
      pendingState = null;
      if (job) {
        applyAddPartsToJob(job, resolvedParts, vendor);
      }
      return;
    }

    if (parsed.intent === 'resolve_disambiguation' && pendingState && pendingState.type === 'disambiguate_job') {
      const job = state.jobs.find(j => j.id === parsed.jobId);
      const action = pendingState.action;
      pendingState = null;
      if (!job) return;
      if (action.intent === 'add_and_order') {
        applyAddPartsToJob(job, action.parts, action.vendor);
      } else if (action.intent === 'final_bill') {
        startBillCountdown(job);
      }
      return;
    }

    if (parsed.intent === 'undo') {
      if (!state.undoStack || state.undoStack.length === 0) {
        speakReply('Undo karne ke liye koi pichli entry nahi hai.');
        return;
      }
      const prev = state.undoStack.pop();
      state.jobs = prev.jobs;
      state.outbox = prev.outbox;
      saveState();
      renderAll();
      speakReply(`Last entry undo ho gaya: ${prev.description}.`);
      return;
    }

    if (parsed.intent === 'earnings_summary') {
      const billed = state.jobs.filter(j => j.status === 'Billed');
      const total = billed.reduce((s, j) => s + jobTotal(j), 0);
      const openCount = state.jobs.filter(j => j.status !== 'Billed').length;
      speakReply(`Aaj ${billed.length} gaadi bill hui, total kamai ${total} rupaye. ${openCount} gaadi abhi open hain.`);
      return;
    }

    if (parsed.intent === 'edit_item') {
      for (const job of state.jobs) {
        for (let i = job.items.length - 1; i >= 0; i--) {
          const item = job.items[i];
          const nameMatch = parsed.partName && item.name.toLowerCase().includes(parsed.partName.toLowerCase());
          const priceMatch = parsed.oldPrice && item.price === parsed.oldPrice;
          if (nameMatch || priceMatch) {
            pushUndo(`Edit ${item.name} on ${job.plate}`);
            item.price = parsed.newPrice;
            saveState();
            renderAll();
            speakReply(`${job.customerName} ke card mein ${item.name} ${parsed.newPrice} kar diya, naya total ${jobTotal(job)}.`);
            return;
          }
        }
      }
      speakReply('Kaunsa item badalna hai samajh nahi aaya. Item ka naam aur naya rate bolo.');
      return;
    }

    if (parsed.intent === 'final_bill') {
      if (parsed.matches.length === 0) {
        speakReply('Yeh gaadi Active Jobs mein nahi mili. Bike number dobara bolo.');
        return;
      }
      if (parsed.matches.length > 1) {
        pendingState = { type: 'disambiguate_job', candidates: parsed.matches, action: parsed };
        const opts = parsed.matches.slice(0, 2).map(j => `${j.customerName} ${j.plate.slice(-4)}`).join(' ya ');
        speakReply(`Kaunsi ${parsed.bikeModel || 'gaadi'}—${opts}?`);
        return;
      }
      startBillCountdown(parsed.matches[0]);
      return;
    }

    if (parsed.intent === 'add_and_order') {
      if (parsed.parts.length === 0) {
        speakReply('Kaunsa part add karna hai? Part ka naam aur rate bolo.');
        return;
      }
      if (parsed.matches.length === 0) {
        speakReply('Kaunsi bike mein add karna hai? Number ya customer naam bolo.');
        return;
      }
      if (parsed.matches.length > 1) {
        pendingState = { type: 'disambiguate_job', candidates: parsed.matches, action: parsed };
        const opts = parsed.matches.slice(0, 2).map(j => `${j.customerName} ${j.plate.slice(-4)}`).join(' ya ');
        speakReply(`Kaunsi ${parsed.bikeModel || 'gaadi'}—${opts}?`);
        return;
      }
      applyAddPartsToJob(parsed.matches[0], parsed.parts, parsed.vendor);
      return;
    }

    if (parsed.intent === 'intake_estimate') {
      const resolvedItems = parsed.parts.length
        ? parsed.parts.map(p => ({ name: p.name, price: p.price || p.defaultPrice }))
        : [{ name: 'General Inspection', price: 150 }];

      pushUndo(`New job ${parsed.plate}`);
      const newJob = {
        id: 'job-' + Date.now(),
        bikeModel: parsed.bikeModel,
        plate: parsed.plate,
        customerName: parsed.customerName,
        items: resolvedItems,
        status: 'Estimate Sent',
        queued: isOffline,
        createdAt: new Date().toISOString()
      };
      state.jobs.unshift(newJob);

      const total = jobTotal(newJob);
      const lines = resolvedItems.map(i => `• ${i.name}: ${formatINR(i.price)}`).join('\n');
      addOutboxMessage({
        type: 'estimate',
        jobId: newJob.id,
        recipient: `${newJob.customerName} (Customer)`,
        body: `🔧 UstadVoice Estimate — ${newJob.bikeModel} (${newJob.plate})\n${lines}\nTotal: ${formatINR(total)}\nTap Approve to start repair.`,
        approved: false
      });

      saveState();
      renderAll();

      const shortSummary = resolvedItems.map(i => `${i.name} ${i.price}`).join(', ');
      if (isOffline) {
        speakReply(`Network nahi hai, ${newJob.customerName} ki ${newJob.bikeModel} card save ho gaya—online hote hi estimate bhej dunga.`);
      } else {
        speakReply(`${newJob.customerName} ki ${newJob.bikeModel} ${newJob.plate.slice(-4)}, total ${total}—${shortSummary}. WhatsApp estimate bhej diya.`);
      }
      return;
    }

    if (parsed.intent === 'vendor_order') {
      pushUndo('Vendor order');
      const names = parsed.parts.map(p => p.name).join(', ');
      addOutboxMessage({
        type: 'vendor',
        recipient: `${parsed.vendor} (Parts Vendor)`,
        body: `📦 Spare Parts Order — Ustad Garage\nPlease send 1x ${names} urgently.`
      });
      saveState();
      renderAll();
      speakReply(`${parsed.vendor} ko ${names} ka order bhej diya.`);
      return;
    }

    speakReply('Samajh nahi aaya. Bike number aur kaam bolo, jaise "Activa 4321 mein clutch wire add karo 180".');
  }

  function renderAll() {
    renderJobs();
    renderOutbox();
    renderEarnings();
  }

  function renderJobs() {
    const activeJobs = state.jobs.filter(j => j.status !== 'Billed');
    el.jobsCount.textContent = activeJobs.length;

    if (state.jobs.length === 0) {
      el.jobsList.innerHTML = '<div class="empty-state">No jobs yet. Tap the mic and speak a bike number!</div>';
      return;
    }

    el.jobsList.innerHTML = state.jobs.map(job => {
      const total = jobTotal(job);
      let statusClass = 'tag-sent';
      let statusLabel = job.status;
      if (job.queued) {
        statusClass = 'tag-queued';
        statusLabel = 'Queued Offline';
      } else if (job.status === 'Approved') {
        statusClass = 'tag-approved';
      } else if (job.status === 'Billed') {
        statusClass = 'tag-billed';
      }

      const itemsHtml = job.items
        .map(it => `<li class="item-row"><span>${escapeHtml(it.name)}</span><strong>${formatINR(it.price)}</strong></li>`)
        .join('');

      return `
        <article class="job-card ${job.status === 'Billed' ? 'billed' : ''}">
          <div class="job-header">
            <div>
              <div class="job-title">${escapeHtml(job.bikeModel)} · ${escapeHtml(job.plate)}</div>
              <div class="job-sub">Customer: ${escapeHtml(job.customerName)}</div>
            </div>
            <span class="status-tag ${statusClass}">${escapeHtml(statusLabel)}</span>
          </div>
          <ul class="item-list">${itemsHtml}</ul>
          <div class="job-footer">
            <span class="job-total">Total: ${formatINR(total)}</span>
            ${
              job.status !== 'Billed'
                ? `<button class="btn-secondary" data-bill-id="${escapeHtml(job.id)}" type="button">Bill Now</button>`
                : '<span class="job-sub">✓ Paid via UPI</span>'
            }
          </div>
        </article>
      `;
    }).join('');

    el.jobsList.querySelectorAll('[data-bill-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const job = state.jobs.find(j => j.id === btn.dataset.billId);
        if (job) startBillCountdown(job);
      });
    });
  }

  function renderOutbox() {
    el.waCount.textContent = state.outbox.length;
    if (state.outbox.length === 0) {
      el.waList.innerHTML = '<div class="empty-state">WhatsApp Outbox is empty.</div>';
      return;
    }

    el.waList.innerHTML = state.outbox.map(msg => {
      const timeStr = new Date(msg.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      const deliveryTag = msg.queued ? '⏳ Queued (Offline)' : '✓✓ Sent';
      return `
        <article class="wa-card ${msg.queued ? 'queued' : ''}">
          <div class="wa-meta">
            <strong>${escapeHtml(msg.recipient)}</strong>
            <span>${deliveryTag} · ${timeStr}</span>
          </div>
          <div class="wa-body">${escapeHtml(msg.body)}</div>
          <div class="wa-actions">
            ${
              msg.type === 'estimate' && !msg.approved
                ? `<button class="btn-approve" data-approve-wa="${escapeHtml(msg.id)}" type="button">✓ Simulate Customer Approve</button>`
                : ''
            }
            ${
              msg.type === 'estimate' && msg.approved
                ? `<span class="status-tag tag-approved">✓ Customer Approved</span>`
                : ''
            }
            ${
              msg.upiLink
                ? `<a class="upi-pill" href="${escapeHtml(msg.upiLink)}" onclick="event.preventDefault(); alert('Mock UPI Payment Link:\\n' + this.href);">Pay via UPI Link →</a>`
                : ''
            }
          </div>
        </article>
      `;
    }).join('');

    el.waList.querySelectorAll('[data-approve-wa]').forEach(btn => {
      btn.addEventListener('click', () => {
        const msg = state.outbox.find(m => m.id === btn.dataset.approveWa);
        if (!msg) return;
        msg.approved = true;
        const job = state.jobs.find(j => j.id === msg.jobId);
        if (job && job.status === 'Estimate Sent') {
          job.status = 'Approved';
          speakReply(`${job.customerName} ne WhatsApp estimate approve kar diya. Kaam shuru karo.`);
        }
        saveState();
        renderAll();
      });
    });
  }

  function renderEarnings() {
    const billed = state.jobs.filter(j => j.status === 'Billed');
    const open = state.jobs.filter(j => j.status !== 'Billed');
    const revenue = billed.reduce((s, j) => s + jobTotal(j), 0);
    const pipeline = open.reduce((s, j) => s + jobTotal(j), 0);
    const queuedCount = state.jobs.filter(j => j.queued).length + state.outbox.filter(m => m.queued).length;

    el.kpiRevenue.textContent = formatINR(revenue);
    el.kpiBilled.textContent = billed.length;
    el.kpiPipeline.textContent = formatINR(pipeline);
    el.kpiQueued.textContent = queuedCount;

    if (billed.length === 0) {
      el.billedList.innerHTML = '<div class="empty-state">No completed bills yet. Say "Activa 4321 ka final bill bhej do".</div>';
      return;
    }

    el.billedList.innerHTML = billed.map(job => `
      <article class="job-card billed">
        <div class="job-header">
          <div>
            <div class="job-title">${escapeHtml(job.customerName)} · ${escapeHtml(job.plate)}</div>
            <div class="job-sub">${escapeHtml(job.bikeModel)} (${job.items.length} items)</div>
          </div>
          <strong class="job-total">${formatINR(jobTotal(job))}</strong>
        </div>
      </article>
    `).join('');
  }

  function initSpeechRecognition() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) return null;

    const rec = new SpeechRec();
    rec.lang = 'hi-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      isListening = true;
      setVoiceUIState('listening');
      el.confidenceText.textContent = 'Listening (hi-IN / en-IN)…';
    };

    rec.onresult = event => {
      const res = event.results[0][0];
      isListening = false;
      handleVoiceInput(res.transcript, res.confidence || 0.9);
    };

    rec.onerror = err => {
      isListening = false;
      setVoiceUIState('idle');
      el.confidenceText.textContent = `Mic error (${err.error}) — use Simulate Voice below`;
    };

    rec.onend = () => {
      if (isListening) {
        isListening = false;
        setVoiceUIState('idle');
      }
    };

    return rec;
  }

  function startListening() {
    if (!recognition) recognition = initSpeechRecognition();
    if (!recognition) {
      el.simDrawer.classList.remove('hidden');
      el.confidenceText.textContent = 'Browser mic unavailable — use Simulate Voice drawer';
      speakReply('Is browser mein mic support nahi hai. Neeche Simulate Voice se test karo.');
      return;
    }
    try {
      if (isListening) {
        recognition.stop();
      } else {
        recognition.start();
      }
    } catch (_) {
      setVoiceUIState('idle');
    }
  }

  function initEvents() {
    document.querySelectorAll('.tab').forEach(tabBtn => {
      tabBtn.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach(b => {
          b.classList.remove('active');
          b.setAttribute('aria-selected', 'false');
        });
        document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
        tabBtn.classList.add('active');
        tabBtn.setAttribute('aria-selected', 'true');
        document.getElementById('tab-' + tabBtn.dataset.tab).classList.add('active');
      });
    });

    el.micBtn.addEventListener('click', startListening);

    el.enginePill.addEventListener('click', async () => {
      try {
        const res = await fetch('/api/cloud-enhance', { method: 'POST' });
        const data = await res.json();
        el.confidenceText.textContent = data.notice || 'Key not set — local Hinglish engine active.';
      } catch (_) {
        el.confidenceText.textContent = 'Cloud API key not set — running on built-in local Hinglish engine.';
      }
    });

    el.themeToggleBtn.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      applyTheme(next);
    });

    el.muteBtn.addEventListener('click', () => {
      soundEnabled = !soundEnabled;
      el.muteBtn.textContent = soundEnabled ? 'Sound On' : 'Muted';
      el.muteBtn.classList.toggle('is-muted', !soundEnabled);
      if (!soundEnabled && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    });

    el.offlineToggle.addEventListener('click', () => {
      isOffline = !isOffline;
      el.offlineToggle.textContent = isOffline ? '● Offline (Queueing)' : '● Online';
      el.offlineToggle.className = isOffline ? 'pill pill-warn' : 'pill pill-ok';
      if (!isOffline) flushOfflineQueue();
    });

    el.noiseToggle.addEventListener('click', () => {
      highNoiseMode = !highNoiseMode;
      el.noiseToggle.textContent = highNoiseMode ? 'Noise: 85dB+' : 'Noise: Low';
      el.noiseToggle.className = highNoiseMode ? 'pill pill-danger' : 'pill pill-neutral';
    });

    el.cancelActionBtn.addEventListener('click', () => {
      handleVoiceInput('Ruko', 0.99);
    });

    el.toggleSimBtn.addEventListener('click', () => {
      el.simDrawer.classList.toggle('hidden');
    });

    el.closeSimBtn.addEventListener('click', () => {
      el.simDrawer.classList.add('hidden');
    });

    el.wakeToggleBtn.addEventListener('click', () => {
      continuousMode = !continuousMode;
      el.wakeToggleBtn.textContent = continuousMode ? 'Auto: On' : 'Auto: Off';
      el.wakeToggleBtn.classList.toggle('is-active', continuousMode);
    });

    document.querySelectorAll('.chip').forEach(chip => {
      chip.addEventListener('click', () => {
        if (chip.dataset.noiseSim === 'true') {
          handleVoiceInput('...horn... active... pad... mumble...', 0.42);
        } else {
          handleVoiceInput(chip.dataset.voice, 0.96);
        }
      });
    });

    el.simForm.addEventListener('submit', e => {
      e.preventDefault();
      const val = el.simInput.value.trim();
      if (!val) return;
      el.simInput.value = '';
      handleVoiceInput(val, 0.95);
    });

    el.resetDemoBtn.addEventListener('click', () => {
      clearBillCountdown();
      pendingState = null;
      state = JSON.parse(JSON.stringify(DEFAULT_SEED));
      saveState();
      renderAll();
      speakReply('Demo data reset ho gaya.');
    });
  }

  async function checkBackendStatus() {
    try {
      const res = await fetch('/api/status');
      const data = await res.json();
      if (data.keys && (data.keys.openai || data.keys.sarvam)) {
        el.enginePill.textContent = 'Cloud AI Active';
        el.enginePill.className = 'pill pill-ok';
      } else {
        el.enginePill.textContent = 'Local Voice · No Key';
        el.enginePill.className = 'pill pill-lavender';
      }
      el.enginePill.title = data.message || '';
    } catch (_) {
      el.enginePill.textContent = 'Local Voice · No Key';
      el.enginePill.className = 'pill pill-lavender';
    }
  }

  applyTheme(loadInitialTheme());
  initEvents();
  renderAll();
  checkBackendStatus();
})();
