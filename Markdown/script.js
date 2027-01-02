const editor = document.getElementById('markdown-input');
const preview = document.getElementById('preview');
const statusText = document.getElementById('status');
const guide = document.getElementById('guide');
const STORAGE_KEY = 'markdown_pro_draft';

const WELCOME = `# 👋 Welcome to the Pro Editor

This interface uses **Gunmetal Grey** (#0f172a) and **Slate** colors for a premium look.

### Features:
- [x] **Yellow** accent headings
- [x] **Blue** action highlights
- [x] Real-time rendering

### Sample Code Block
\`\`\`javascript
const theme = "Gunmetal";
console.log(\`Running in \${theme} mode\`);
\`\`\`

> Use this for private notes, documentation, or drafting emails etc.`;

function render() {
    if (window.marked && window.DOMPurify) {
        preview.innerHTML = DOMPurify.sanitize(marked.parse(editor.value), { FORBID_TAGS: ['style', 'form'] });
    } else {
        preview.textContent = 'The preview could not load. Check your connection and refresh.';
    }
}

function saveDraft() {
    try {
        localStorage.setItem(STORAGE_KEY, editor.value);
        statusText.textContent = 'Draft saved in this browser';
    } catch {
        statusText.textContent = 'Draft not saved. Download to keep it.';
    }
}

function loadDraft() {
    try {
        return localStorage.getItem(STORAGE_KEY);
    } catch {
        return null;
    }
}

function update() {
    render();
    saveDraft();
}

editor.addEventListener('input', update);

let allowTabOut = false;

editor.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        allowTabOut = true;
        return;
    }
    if (e.key === 'Tab' && !e.shiftKey && !allowTabOut) {
        e.preventDefault();
        document.execCommand('insertText', false, '    ');
    }
    allowTabOut = false;
});

document.getElementById('help-btn').addEventListener('click', () => guide.showModal());

document.getElementById('clear-btn').addEventListener('click', () => {
    if (confirm('Clear all content? This cannot be undone.')) {
        editor.value = '';
        update();
        editor.focus();
    }
});

document.getElementById('download-btn').addEventListener('click', () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([editor.value], { type: 'text/markdown' }));
    link.download = 'draft.md';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});

editor.value = loadDraft() ?? WELCOME;
render();
