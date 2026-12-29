// Analytics

// Operation in progress, for error reports
let currentOp = '';

export function setCurrentOp(op) {
    currentOp = op;
}

const analyticsURL = 'https://stefanschmidtart.com/radpro/';

window.addEventListener('error', (event) => {
    const url = new URL(`${analyticsURL}error`);
    url.searchParams.append('op', currentOp);
    if (event.error) {
        url.searchParams.append('message', event.error.message);
        url.searchParams.append('stack', event.error.stack);
    } else {
        url.searchParams.append('message', event.message);
        url.searchParams.append('lineno', event.lineno);
        url.searchParams.append('colno', event.colno);
    }
    fetch(url).catch((reason) => { });
});

window.addEventListener('unhandledrejection', (event) => {
    const url = new URL(`${analyticsURL}error`);
    url.searchParams.append('op', currentOp);
    url.searchParams.append('message', event.reason.message);
    url.searchParams.append('stack', event.reason.stack);
    fetch(url);
});

export function sendDetectAnalytics(deviceInfo) {
    const url = new URL(`${analyticsURL}detect`);
    url.searchParams.append('hardware', deviceInfo.hardware);
    url.searchParams.append('software', deviceInfo.software);
    url.searchParams.append('version', deviceInfo.version);
    url.searchParams.append('languageCode', deviceInfo.languageCode);
    url.searchParams.append('id', deviceInfo.id);
    fetch(url);
}

export function sendInstallAnalytics(firmwareName, isCustom) {
    const url = new URL(`${analyticsURL}install`);
    if (isCustom) {
        url.searchParams.append('custom', 1);
    }
    url.searchParams.append('firmware', firmwareName);
    fetch(url);
}

export function sendSuccessAnalytics() {
    const url = new URL(`${analyticsURL}success`);
    fetch(url);
}
