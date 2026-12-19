// Where the site sends data for improving the analysis. Empty = that part is off.
// fb: the Firebase web app's projectId and apiKey (not secrets: the database rules decide what may be written).
// clipUrl: the Google Apps Script web app that keeps the short clips in Google Drive (tools/apps-script/Code.gs).
window.PEC_CFG = {
  fb: { projectId: 'pe-coach-54e65', apiKey: 'AIzaSyA08nY9IYv9EpbmM_arw7PTIqyrYMyyUtA' },
  clipUrl: 'https://script.google.com/macros/s/AKfycbwJfYVeyvqjFT4wwvsUEreASF02mGz8Y0PHmo_UPe1JZqzxxkdfO8iGHo-KjV852Ns4Gw/exec',
};
