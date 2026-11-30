/**
 * UstadVoice Hinglish Workshop NLP Engine
 * Handles Indian workshop phonetic slang, Hindi/Hinglish number phrases,
 * multi-vehicle disambiguation, missing-price defaults, and intent parsing.
 */
(function (global) {
  const PART_CATALOG = [
    { key: 'front brake pad', name: 'Front Brake Pad', defaultPrice: 250, aliases: ['front brake pad', 'brake pad', 'disc pad', 'dispad', 'dis pad', 'brek pad', 'front pad'] },
    { key: 'rear brake shoe', name: 'Rear Brake Shoe', defaultPrice: 220, aliases: ['rear brake shoe', 'brake shoe', 'brek shu', 'piche ka brake'] },
    { key: 'engine oil', name: 'Engine Oil', defaultPrice: 450, aliases: ['engine oil', 'mobiloil', 'mobil oil', 'oil', 'tel', 'castrol', 'motul'] },
    { key: 'clutch wire', name: 'Clutch Wire', defaultPrice: 180, aliases: ['clutch wire', 'clach wire', 'clach taar', 'clutch taar', 'clutch cable'] },
    { key: 'accelerator wire', name: 'Accelerator Wire', defaultPrice: 160, aliases: ['accelerator wire', 'race wire', 'race taar', 'throttle cable'] },
    { key: 'brake wire', name: 'Brake Wire', defaultPrice: 150, aliases: ['brake wire', 'brek taar', 'brake cable'] },
    { key: 'spark plug', name: 'Spark Plug', defaultPrice: 140, aliases: ['spark plug', 'spak plag', 'plug', 'plag'] },
    { key: 'air filter', name: 'Air Filter', defaultPrice: 190, aliases: ['air filter', 'hawa filter', 'filter'] },
    { key: 'chain sprocket', name: 'Chain Sprocket Kit', defaultPrice: 950, aliases: ['chain sprocket', 'chain spocket', 'chen spocket', 'sprocket', 'chain set'] },
    { key: 'clutch plate', name: 'Clutch Plate Set', defaultPrice: 850, aliases: ['clutch plate', 'clach plate', 'clutch plet'] },
    { key: 'shock absorber', name: 'Shock Absorber', defaultPrice: 750, aliases: ['shock absorber', 'shocker', 'shokar', 'suspension'] },
    { key: 'battery', name: '12V Battery', defaultPrice: 1350, aliases: ['battery', 'batri', 'amaron', 'exide'] },
    { key: 'headlight bulb', name: 'Headlight Bulb', defaultPrice: 160, aliases: ['headlight bulb', 'headlight', 'hedlight', 'bulb', 'balb'] },
    { key: 'indicator', name: 'Indicator Light', defaultPrice: 120, aliases: ['indicator', 'indikater', 'side light'] },
    { key: 'horn', name: 'Electric Horn', defaultPrice: 220, aliases: ['horn', 'horan', 'haran'] },
    { key: 'tyre tube', name: 'Tyre Tube', defaultPrice: 320, aliases: ['tyre tube', 'tube', 'tyub', 'tayar tube'] },
    { key: 'puncture', name: 'Tyre Puncture Repair', defaultPrice: 80, aliases: ['puncture', 'panchar', 'puncher'] },
    { key: 'full service', name: 'General Servicing', defaultPrice: 350, aliases: ['full service', 'servicing', 'service', 'sarvising'] },
    { key: 'washing', name: 'Foam Washing', defaultPrice: 100, aliases: ['washing', 'wash', 'dhulai'] },
    { key: 'labour', name: 'Labour Charges', defaultPrice: 300, aliases: ['labour', 'labor', 'majduri', 'fitting', 'charge', 'charges'] }
  ];

  const BIKE_MODELS = [
    'Honda Activa', 'Activa', 'TVS Jupiter', 'Jupiter', 'Hero Splendor', 'Splendor',
    'Bajaj Pulsar', 'Pulsar', 'Suzuki Access', 'Access', 'Royal Enfield Classic',
    'Bullet', 'Honda Shine', 'Shine', 'TVS Apache', 'Apache', 'Hero Passion',
    'Passion', 'Bajaj Platina', 'Platina', 'Yamaha FZ', 'Dio', 'NTorq'
  ];

  const HINDI_NUMBER_PHRASES = [
    ['ek hazaar paanch sau', 1500],
    ['dedh hazaar', 1500],
    ['ek hazaar do sau', 1200],
    ['baarah sau', 1200],
    ['gyaarah sau', 1100],
    ['ek hazaar', 1000],
    ['das sau', 1000],
    ['saade nau sau', 950],
    ['nau sau', 900],
    ['saade aath sau', 850],
    ['aath sau', 800],
    ['saade saat sau', 750],
    ['saat sau', 700],
    ['saade chhe sau', 650],
    ['chhe sau', 600],
    ['che sau', 600],
    ['saade paanch sau', 550],
    ['paanch sau', 500],
    ['panch sau', 500],
    ['paune paanch sau', 475],
    ['saade chaar sau', 450],
    ['sade char sau', 450],
    ['chaar sau', 400],
    ['char sau', 400],
    ['paune chaar sau', 375],
    ['saade teen sau', 350],
    ['sade tin sau', 350],
    ['teen sau', 300],
    ['tin sau', 300],
    ['paune teen sau', 275],
    ['dhai sau', 250],
    ['daai sau', 250],
    ['do sau pachas', 250],
    ['do sau', 200],
    ['ek sau assi', 180],
    ['ek sau assii', 180],
    ['dedh sau', 150],
    ['ek sau pachas', 150],
    ['ek sau bees', 120],
    ['ek sau', 100],
    ['sau', 100],
    ['assi', 80],
    ['pachas', 50]
  ];

  function normalizeNumbers(rawText) {
    let text = rawText.toLowerCase();
    const sorted = [...HINDI_NUMBER_PHRASES].sort((a, b) => b[0].length - a[0].length);
    for (const [phrase, val] of sorted) {
      const re = new RegExp('\\b' + phrase.replace(/\s+/g, '\\s+') + '\\b', 'gi');
      text = text.replace(re, String(val));
    }
    return text;
  }

  function stripWakePhrase(text) {
    return text.replace(/^\s*(hey\s+ustad|hello\s+ustad|ustad\s+ji|ustad)[,:\s-]*/i, '').trim();
  }

  function extractPlate(text) {
    const fullMatch = text.match(/\b([A-Za-z]{2}[-\s]?\d{1,2}[-\s]?[A-Za-z]{0,2}[-\s]?\d{4})\b/);
    if (fullMatch) {
      return fullMatch[1].toUpperCase().replace(/\s+/g, '-');
    }
    const shortMatch = text.match(/\b(\d{4})\b/);
    if (shortMatch) {
      return shortMatch[1];
    }
    return null;
  }

  function extractBikeModel(text) {
    const lower = text.toLowerCase();
    for (const model of BIKE_MODELS) {
      if (lower.includes(model.toLowerCase())) {
        if (model === 'Activa') return 'Honda Activa';
        if (model === 'Jupiter') return 'TVS Jupiter';
        if (model === 'Splendor') return 'Hero Splendor';
        if (model === 'Pulsar') return 'Bajaj Pulsar';
        if (model === 'Access') return 'Suzuki Access';
        if (model === 'Shine') return 'Honda Shine';
        if (model === 'Apache') return 'TVS Apache';
        return model;
      }
    }
    return null;
  }

  function extractCustomerName(text) {
    const honorific = text.match(/\b([A-Z][a-z]+)\s+(ji|bhai|sir|madam|bhaiya)\b/i);
    if (honorific) {
      const name = honorific[1].charAt(0).toUpperCase() + honorific[1].slice(1).toLowerCase();
      const suffix = honorific[2].toLowerCase();
      if (!['activa', 'honda', 'hero', 'bajaj', 'sharma', 'ustad'].includes(name.toLowerCase())) {
        return `${name} ${suffix}`;
      }
    }
    const named = text.match(/customer\s+([A-Za-z]+)/i);
    if (named) {
      return named[1].charAt(0).toUpperCase() + named[1].slice(1).toLowerCase();
    }
    return null;
  }

  function extractVendor(text) {
    const match = text.match(/\b([A-Za-z]+\s+(?:auto|motors|spares|parts|traders))\b/i);
    if (match) {
      return match[1]
        .split(/\s+/)
        .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
    }
    if (/sharma/i.test(text)) return 'Sharma Auto';
    return null;
  }

  function extractPartsAndPrices(normalizedText) {
    const found = [];
    const usedKeys = new Set();

    const matches = [];
    for (const part of PART_CATALOG) {
      const sortedAliases = [...part.aliases].sort((a, b) => b.length - a.length);
      for (const alias of sortedAliases) {
        const re = new RegExp('\\b' + alias.replace(/\s+/g, '\\s+') + '\\b', 'gi');
        const m = re.exec(normalizedText);
        if (m && !usedKeys.has(part.key)) {
          usedKeys.add(part.key);
          matches.push({ part, index: m.index, end: m.index + m[0].length, alias: m[0] });
          break;
        }
      }
    }

    matches.sort((a, b) => a.index - b.index);

    for (let i = 0; i < matches.length; i++) {
      const curr = matches[i];
      const nextStart = i + 1 < matches.length ? matches[i + 1].index : normalizedText.length;
      const sliceAfter = normalizedText.slice(curr.end, Math.min(nextStart, curr.end + 42));
      const sliceBefore = normalizedText.slice(Math.max(0, curr.index - 18), curr.index);

      const priceMatchAfter = sliceAfter.match(/(?:₹|rs\.?\s*)?\b(\d{2,4})\b(?!\s*(?:piece|pcs|number))/i);
      const priceMatchBefore = sliceBefore.match(/(?:₹|rs\.?\s*)?\b(\d{2,3})\b\s*$/i);

      let price = null;
      if (priceMatchAfter) {
        const val = parseInt(priceMatchAfter[1], 10);
        if (val >= 20 && val <= 3500) price = val;
      } else if (priceMatchBefore) {
        const val = parseInt(priceMatchBefore[1], 10);
        if (val >= 20 && val <= 3500) price = val;
      }

      found.push({
        key: curr.part.key,
        name: curr.part.name,
        price,
        defaultPrice: curr.part.defaultPrice
      });
    }

    return found;
  }

  function findMatchingJobs(jobs, { plate, bikeModel, customerName, rawText }) {
    const openJobs = jobs.filter(j => j.status !== 'Billed');
    const pool = openJobs.length ? openJobs : jobs;

    if (plate) {
      const cleanDigits = plate.replace(/[^0-9]/g, '');
      const plateMatches = pool.filter(j => {
        const jp = j.plate.replace(/[^0-9]/g, '');
        return j.plate.toLowerCase() === plate.toLowerCase() || (cleanDigits.length >= 4 && jp.endsWith(cleanDigits.slice(-4)));
      });
      if (plateMatches.length) return plateMatches;
    }

    if (customerName) {
      const first = customerName.split(' ')[0].toLowerCase();
      const custMatches = pool.filter(j => j.customerName.toLowerCase().includes(first));
      if (custMatches.length) return custMatches;
    }

    if (bikeModel) {
      const shortModel = bikeModel.split(' ').pop().toLowerCase();
      const modelMatches = pool.filter(j => j.bikeModel.toLowerCase().includes(shortModel));
      if (modelMatches.length) return modelMatches;
    }

    const lower = rawText.toLowerCase();
    const nameScan = pool.filter(j => lower.includes(j.customerName.split(' ')[0].toLowerCase()));
    if (nameScan.length) return nameScan;

    return [];
  }

  function parseCommand(rawInput, jobs, pendingState) {
    const cleaned = stripWakePhrase(rawInput || '');
    const normalized = normalizeNumbers(cleaned);
    const lower = normalized.toLowerCase();

    if (/\b(ruko|stop|cancel|mat bhejo|band karo)\b/i.test(lower)) {
      return { intent: 'cancel', cleaned, normalized };
    }

    if (pendingState && pendingState.type === 'confirm_price') {
      if (/\b(haan|han|yes|ok|okay|theek|thik|rakh|rakho|kar do)\b/i.test(lower)) {
        return { intent: 'confirm_price', accepted: true, customPrice: null, cleaned };
      }
      const numMatch = lower.match(/\b(\d{2,4})\b/);
      if (numMatch) {
        return { intent: 'confirm_price', accepted: true, customPrice: parseInt(numMatch[1], 10), cleaned };
      }
    }

    if (pendingState && pendingState.type === 'disambiguate_job') {
      const plate = extractPlate(cleaned);
      const customerName = extractCustomerName(cleaned);
      const matches = findMatchingJobs(pendingState.candidates, {
        plate,
        bikeModel: null,
        customerName,
        rawText: cleaned
      });
      if (matches.length === 1) {
        return { intent: 'resolve_disambiguation', jobId: matches[0].id, cleaned };
      }
    }

    if (/\b(undo|wapas|hatao|delete last|pichla hata)\b/i.test(lower)) {
      return { intent: 'undo', cleaned };
    }

    if (/\b(aaj ka total|today.*total|kitna hua|earning|kamai|hisab|total kitna)\b/i.test(lower)) {
      return { intent: 'earnings_summary', cleaned };
    }

    const editMatch = lower.match(/(?:nahi|change|badal|edit).*?\b(\d{2,4})\b\s*(?:nahi|se|to)?\s*\b(\d{2,4})\b/i);
    if (editMatch || (/\bnahi\b/i.test(lower) && /\bkaro\b/i.test(lower))) {
      const parts = extractPartsAndPrices(normalized);
      const nums = (lower.match(/\b\d{2,4}\b/g) || []).map(n => parseInt(n, 10)).filter(n => n >= 20 && n <= 3500);
      if (nums.length >= 1) {
        return {
          intent: 'edit_item',
          partName: parts.length ? parts[0].name : null,
          oldPrice: nums.length >= 2 ? nums[0] : null,
          newPrice: nums[nums.length - 1],
          cleaned
        };
      }
    }

    const plate = extractPlate(cleaned);
    const bikeModel = extractBikeModel(cleaned);
    const customerName = extractCustomerName(cleaned);
    const vendor = extractVendor(cleaned);
    const parts = extractPartsAndPrices(normalized);
    const matches = findMatchingJobs(jobs, { plate, bikeModel, customerName, rawText: cleaned });

    if (/\b(final bill|bill bhej|invoice|bill bana|payment link|upi link)\b/i.test(lower)) {
      return {
        intent: 'final_bill',
        plate,
        bikeModel,
        customerName,
        matches,
        cleaned
      };
    }

    const wantsVendorOrder = Boolean(vendor) || /\b(order|bhejne bol|bhejne ka|message daal|mangwa)\b/i.test(lower);
    const wantsAdd = /\b(add karo|jodo|daal do|lagana hai|add)\b/i.test(lower) || (wantsVendorOrder && parts.length > 0);
    const wantsEstimate = /\b(estimate|job card|naya card|nayi bike)\b/i.test(lower);

    if (wantsAdd && !wantsEstimate) {
      return {
        intent: 'add_and_order',
        plate,
        bikeModel,
        customerName,
        vendor: wantsVendorOrder ? (vendor || 'Sharma Auto') : null,
        parts,
        matches,
        cleaned
      };
    }

    if (wantsEstimate || (bikeModel && parts.length > 0)) {
      return {
        intent: 'intake_estimate',
        plate: plate || `MH-12-${Math.floor(1000 + Math.random() * 9000)}`,
        hasExplicitPlate: Boolean(plate),
        bikeModel: bikeModel || 'Two-Wheeler',
        customerName: customerName || 'Walk-in Customer',
        parts,
        matches,
        cleaned
      };
    }

    if (wantsVendorOrder && parts.length > 0) {
      return {
        intent: 'vendor_order',
        vendor: vendor || 'Sharma Auto',
        parts,
        cleaned
      };
    }

    return { intent: 'unknown', cleaned, normalized };
  }

  global.UstadNLP = {
    PART_CATALOG,
    parseCommand,
    normalizeNumbers,
    extractPartsAndPrices
  };
})(window);
