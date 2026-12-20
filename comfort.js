// Keep the primary task visible and reveal supporting tools on request.
const drawQuestMap = renderTree;
renderTree = function () {
    drawQuestMap();
    const selection = document.querySelector('.map-selection');
    if (!selection) return;

    const actions = selection.querySelector('.row');
    const extraActions = ['mapDoubt', 'mapSchedule', 'mapAdd', 'mapEdit']
        .map(id => document.getElementById(id))
        .filter(button => button && !button.classList.contains('hidden'));

    if (treeNode()?.kind === 'adventure') {
        document.getElementById('mapAdd').classList.add('hidden');
        selection.classList.add('quest-overview');
    } else if (extraActions.length) {
        const tools = document.createElement('details');
        tools.className = 'step-tools';
        const summary = document.createElement('summary');
        summary.textContent = 'More options';
        const toolButtons = document.createElement('div');
        toolButtons.className = 'row';
        tools.append(summary, toolButtons);
        extraActions.forEach(button => toolButtons.append(button));
        actions.append(tools);
    }

    const note = document.createElement('p');
    note.className = 'quiet-encouragement';
    note.textContent = treeNode()?.done
        ? 'That step counts. Take a moment before choosing another.'
        : 'You can feel unsure and still take one small step.';
    selection.append(note);
};

const encouragementButton = document.getElementById('toggleTools');
encouragementButton.removeAttribute('aria-expanded');
encouragementButton.onclick = () => show('confidence');

const focusSection = document.getElementById('today');
const focusHeading = focusSection.querySelector('h1');
focusHeading.textContent = 'Just this next step.';
const focusSidebar = focusSection.querySelector('.layout > .stack:last-child');
if (focusSidebar) {
    focusSidebar.classList.add('focus-support');
    const upcoming = focusSidebar.querySelector('#upcoming')?.closest('article');
    const wins = focusSidebar.querySelector('#wins')?.closest('article');
    if (upcoming) upcoming.classList.add('focus-upcoming');
    if (wins) wins.classList.add('focus-wins');
}
renderTree();

// Keep map navigation available without filling the phone screen with controls.
const drawComfortMap = renderTree;
renderTree = function () {
    drawComfortMap();
    const toolbar = document.querySelector('.map-toolbar');
    if (!toolbar) return;
    const controls = document.createElement('details');
    controls.className = 'map-view-controls';
    const summary = document.createElement('summary');
    summary.textContent = 'Map view';
    const buttons = document.createElement('div');
    buttons.className = 'row';
    for (const id of ['zoomOut', 'zoomLabel', 'zoomIn', 'mapCenter', 'collapseMap']) {
        const element = document.getElementById(id);
        if (element) buttons.append(element);
    }
    controls.append(summary, buttons);
    toolbar.querySelector('.row').append(controls);
};
renderTree();

const focusActions = document.getElementById('start').parentElement;
const focusTools = document.createElement('details');
focusTools.className = 'focus-tools';
const focusToolsLabel = document.createElement('summary');
focusToolsLabel.textContent = 'Notes and focus tools';
focusTools.append(focusToolsLabel);
const bookmark = document.getElementById('bookmark');
const bookmarkLabel = document.querySelector('label[for="bookmark"]');
focusTools.append(bookmarkLabel, bookmark, document.getElementById('resetBrain'), document.getElementById('reset'));
focusActions.append(document.getElementById('pauseSave'));
focusActions.after(focusTools);
const startNote = document.createElement('p');
startNote.className = 'focus-encouragement';
startNote.textContent = 'You can feel unsure and still take one small step.';
focusActions.before(startNote);

const backupTools = document.createElement('details');
backupTools.className = 'backup-tools';
const backupSummary = document.createElement('summary');
backupSummary.textContent = 'Save or restore a backup';
backupTools.append(backupSummary);
const backupButton = document.getElementById('backup');
const restoreLabel = document.getElementById('restore').closest('label');
backupTools.append(backupButton, restoreLabel);
document.querySelector('footer').append(backupTools);
