// worker.js (Web Worker)
self.onmessage = (e) => {
  const { action, imei } = e.data;
  if (action === "validate") {
    const valid = validateIMEI(imei);
    self.postMessage({ action: "validateResult", valid });
  } else if (action === "detectFraud") {
    // Simulate heavy computation for fraud (e.g., check duplicates in mock DB)
    const isFraud = Math.random() > 0.5; // Mock
    self.postMessage({ action: "fraudResult", isFraud });
  }
};

function validateIMEI(imei) {
  if (!/^\d{15}$/.test(imei)) return false;
  let sum = 0;
  for (let i = 0; i < imei.length; i++) {
    let digit = parseInt(imei[i]);
    if (i % 2 === 1) digit = digit * 2 > 9 ? digit * 2 - 9 : digit * 2;
    sum += digit;
  }
  return sum % 10 === 0;
}
