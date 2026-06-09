document.addEventListener('DOMContentLoaded', () => {
  const openOptions = document.getElementById('openOptions');
  openOptions?.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });
});
