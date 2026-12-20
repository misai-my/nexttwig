const branchRetentionMs = 7 * 24 * 60 * 60 * 1000;
let pendingRemovalId = null;

const removedSection = document.createElement('details');
removedSection.className = 'removed-branches';
const removedSummary = document.createElement('summary');
removedSummary.textContent = 'Recently removed branches';
const removedDescription = document.createElement('p');
removedDescription.textContent = 'Restore branches for seven days after removal. Expired branches are cleared when you next use NextTwig.';
const removedList = document.createElement('div');
removedSection.append(removedSummary, removedDescription, removedList);
document.querySelector('footer').append(removedSection);

const removalDialog = document.createElement('dialog');
removalDialog.className = 'remove-branch-dialog';
removalDialog.setAttribute('aria-labelledby', 'removeBranchTitle');
removalDialog.innerHTML = `
    <h2 id="removeBranchTitle">Remove this branch?</h2>
    <p id="removeBranchName"></p>
    <p>This branch and all its smaller steps will leave your map. You can restore them from Recently removed branches for seven days.</p>
    <div class="row">
        <button id="keepBranch" class="primary">Keep branch</button>
        <button id="confirmRemoveBranch" class="remove-action">Remove branch</button>
    </div>
`;
document.body.append(removalDialog);
document.getElementById('keepBranch').onclick = () => removalDialog.close();
removalDialog.addEventListener('close', () => { pendingRemovalId = null; });

function findBranch(root, id, parent = null) {
    if (!root) return null;
    if (root.id === id) return { node: root, parent };
    for (const child of root.children || []) {
        const found = findBranch(child, id, root);
        if (found) return found;
    }
    return null;
}

// Persist before announcing success, so a storage failure keeps the live map intact.
function commitBranchChange(change) {
    const nextState = JSON.parse(JSON.stringify(s));
    try {
        change(nextState);
        localStorage.setItem('steady-v1', JSON.stringify(nextState));
    } catch (error) {
        toast(error.message || 'Could not save this change. Your branch is still available.');
        return false;
    }
    s = nextState;
    return true;
}

function removedBranches() {
    return Array.isArray(s.removedBranches) ? s.removedBranches : [];
}

function refreshRemovedBranches() {
    const entries = removedBranches();
    const now = Date.now();
    const active = entries.filter(entry => entry.node && Number.isFinite(entry.expiresAt) && entry.expiresAt > now);
    if (active.length !== entries.length) {
        try {
            localStorage.setItem('steady-v1', JSON.stringify({ ...s, removedBranches: active }));
            s.removedBranches = active;
        } catch {
            toast('Could not clear expired branches. Your current map is still available.');
        }
    }
    removedList.replaceChildren();
    for (const entry of active) {
        const row = document.createElement('div');
        row.className = 'removed-branch-row';
        const text = document.createElement('div');
        const title = document.createElement('strong');
        title.textContent = entry.node.title;
        const deadline = document.createElement('p');
        deadline.className = 'small muted';
        deadline.textContent = 'Restore before ' + new Date(entry.expiresAt).toLocaleString([], {
            month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
        });
        const restore = document.createElement('button');
        restore.textContent = 'Restore';
        restore.setAttribute('aria-label', 'Restore ' + entry.node.title);
        restore.onclick = () => restoreBranch(entry.id);
        text.append(title, deadline);
        row.append(text, restore);
        removedList.append(row);
    }
    if (!active.length) {
        const empty = document.createElement('p');
        empty.textContent = 'No recently removed branches.';
        removedList.append(empty);
    }
}

function restoreBranch(entryId) {
    const entry = removedBranches().find(item => item.id === entryId);
    if (!entry || entry.expiresAt <= Date.now()) {
        refreshRemovedBranches();
        toast('The restoration window for this branch has ended.');
        return;
    }
    let usedOverview = false;
    const saved = commitBranchChange(nextState => {
        const checkDuplicates = node => {
            if (findBranch(nextState.tree, node.id)) throw new Error('This branch already exists on your map.');
            (node.children || []).forEach(checkDuplicates);
        };
        checkDuplicates(entry.node);
        const originalParent = findBranch(nextState.tree, entry.parentId)?.node;
        const parent = originalParent || nextState.tree;
        usedOverview = !originalParent;
        parent.children = parent.children || [];
        const index = originalParent ? Math.min(entry.index, parent.children.length) : parent.children.length;
        parent.children.splice(index, 0, entry.node);
        nextState.removedBranches = nextState.removedBranches.filter(item => item.id !== entryId);
    });
    if (!saved) return;
    treePath = [];
    treeAdding = false;
    mapEditing = false;
    renderTree();
    toast(usedOverview ? 'Restored as a main quest because its previous parent is no longer on the map.' : 'Branch and its smaller steps restored.');
}

document.getElementById('confirmRemoveBranch').onclick = () => {
    const id = pendingRemovalId;
    const location = findBranch(s.tree, id);
    if (!location?.parent) return;
    const fallbackPath = mapRecords().get(location.parent.id)?.path || [];
    const saved = commitBranchChange(nextState => {
        const branch = findBranch(nextState.tree, id);
        const index = branch.parent.children.findIndex(child => child.id === id);
        nextState.removedBranches = Array.isArray(nextState.removedBranches) ? nextState.removedBranches : [];
        nextState.removedBranches.unshift({
            id: uid(), node: branch.node, parentId: branch.parent.id, index,
            removedAt: Date.now(), expiresAt: Date.now() + branchRetentionMs
        });
        branch.parent.children.splice(index, 1);
    });
    if (!saved) return;
    const removedId = s.removedBranches[0].id;
    if (activeTreeNode && findBranch(location.node, activeTreeNode)) activeTreeNode = null;
    treePath = fallbackPath;
    treeAdding = false;
    mapEditing = false;
    removalDialog.close();
    renderTree();
    toast('Branch removed. You can restore it for seven days.');
    clearTimeout(toastTimer);
    const undo = document.createElement('button');
    undo.textContent = 'Undo';
    undo.onclick = () => {
        document.getElementById('toast').classList.add('hidden');
        restoreBranch(removedId);
    };
    const dismiss = document.createElement('button');
    dismiss.textContent = 'Dismiss';
    dismiss.onclick = () => document.getElementById('toast').classList.add('hidden');
    document.getElementById('toast').append(undo, dismiss);
};

const drawMapWithBranchTools = renderTree;
renderTree = function () {
    drawMapWithBranchTools();
    const current = treeNode();
    if (current && current.kind !== 'adventure') {
        const tools = document.querySelector('.step-tools > .row');
        const remove = document.createElement('button');
        remove.className = 'remove-action';
        remove.textContent = 'Remove branch';
        remove.onclick = () => {
            pendingRemovalId = current.id;
            document.getElementById('removeBranchName').textContent = current.title;
            removalDialog.showModal();
            document.getElementById('keepBranch').focus();
        };
        tools?.append(remove);
    }
    refreshRemovedBranches();
};
removedSection.addEventListener('toggle', () => {
    if (removedSection.open) refreshRemovedBranches();
});
document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshRemovedBranches();
});
renderTree();
