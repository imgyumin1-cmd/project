// Where the site sends data for improving the analysis. Empty = that part is off.
// fb: the Firebase web app's projectId and apiKey (not secrets: the database rules decide what may be written).
// clipUrl: the Google Apps Script web app that keeps the short clips in Google Drive (tools/apps-script/Code.gs).
window.PEC_CFG = {
  fb: { projectId: '', apiKey: '' },
  clipUrl: '',
};
