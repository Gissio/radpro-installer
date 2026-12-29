// Analytics

const analyticsURL = 'https://stefanschmidtart.com/radpro/';

// Operation in progress, for error reports
let currentOp = '';

export function setCurrentOp(op) {
    currentOp = op;
}

function sendAnalytics(name, params = {}) {
    // Not handling a failed request would send another error report
    fetch(`${analyticsURL}${name}?${new URLSearchParams(params)}`).catch(() => { });
}

function sendErrorAnalytics({ message, stack = '' }) {
    sendAnalytics('error', { op: currentOp, message, stack });
}

window.addEventListener('error', event => sendErrorAnalytics(event.error ?? event));
window.addEventListener('unhandledrejection', event => sendErrorAnalytics(event.reason));

export function sendDetectAnalytics({ hardware, software, version, languageCode, id }) {
    sendAnalytics('detect', { hardware, software, version, languageCode, id });
}

export function sendInstallAnalytics(firmware, isCustom) {
    sendAnalytics('install', isCustom ? { custom: 1, firmware } : { firmware });
}

export function sendSuccessAnalytics() {
    sendAnalytics('success');
}
