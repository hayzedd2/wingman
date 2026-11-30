export default defineBackground(() => {
  // Clicking the toolbar icon opens the side panel. The side panel itself is
  // declared by the sidepanel entrypoint, which WXT writes into the manifest.
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch((error) => console.error('Could not configure the side panel', error));
});
