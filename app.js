// ============================================
// 🔥 CONFIGURAÇÃO DO FIREBASE
// Coloque sua apiKey abaixo!
// ============================================
const firebaseConfig = {
    apiKey: "AIzaSyAN8paneK7-vVWZLStblw83K-ay4nMUmrc",
    authDomain: "meu-financeiro-4e1c5.firebaseapp.com",
    projectId: "meu-financeiro-4e1c5",
    storageBucket: "meu-financeiro-4e1c5.firebasestorage.app",
    messagingSenderId: "920729446706",
    appId: "1:920729446706:web:1c06c314e89d1cb9060f2b",
    measurementId: "G-M980X206E8"
};

// ============================================
// VARIÁVEIS DE MEMÓRIA DO APLICATIVO
// ============================================
let db = null;
let familyDocRef = null;
let useCloud = false;

let currentItems = [];
let currentHistory = [];
let currentBudget = 0;
let editingItemId = null;

// ============================================
// INICIALIZAÇÃO (Ligar motor na nuvem ou local)
// ============================================
function initSystem() {
    const hasValidKey = firebaseConfig.apiKey && 
                        firebaseConfig.apiKey !== "" && 
                        firebaseConfig.apiKey !== "AIzaSyAN8paneK7-vVWZLStblw83K-ay4nMUmrc";

    if (hasValidKey && typeof firebase !== 'undefined') {
        try {
            firebase.initializeApp(firebaseConfig);
            db = firebase.firestore();

            // Ativa memória offline para não travar se cair o sinal no fundo do mercado
            db.enablePersistence({ synchronizeTabs: true }).catch(() => {});

            // Documento único compartilhado por toda a família (sem precisar de login!)
            familyDocRef = db.collection('familia_compras').doc('lista_casa');
            useCloud = true;

            startCloudListeners();
        } catch (err) {
            console.error("Erro ao iniciar Firebase:", err);
            fallbackToLocal("📴 Modo Local");
        }
    } else {
        fallbackToLocal("📴 Sem Chave (Local)");
    }
}

function fallbackToLocal(statusText) {
    useCloud = false;
    setSyncBadge(statusText, 'offline');
    loadFromLocalStorage();
}

function setSyncBadge(text, stateClass) {
    const badge = document.getElementById('sync-status');
    badge.textContent = text;
    badge.className = `sync-badge ${stateClass}`;
}

// ============================================
// SINCRONIZAÇÃO EM TEMPO REAL (FIREBASE)
// ============================================
function startCloudListeners() {
    // 1. Ouve mudanças no Orçamento da família
    familyDocRef.onSnapshot(doc => {
        setSyncBadge("☁️ Família Online", "online");
        if (doc.exists && doc.data().budget !== undefined) {
            currentBudget = doc.data().budget;
            document.getElementById('budget-input').value = formatNumberInput(currentBudget);
            refreshUI();
        }
    }, err => {
        console.error("Permissão negada ou sem rede:", err);
        fallbackToLocal("⚠️ Verifique Regras Firebase");
        showToast("Sem acesso à nuvem. Usando memória do aparelho.");
    });

    // 2. Ouve mudanças nos Itens da Lista Atual
    familyDocRef.collection('itens')
        .orderBy('createdAt', 'desc')
        .onSnapshot(snapshot => {
            currentItems = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            refreshUI();
        });

    // 3. Ouve mudanças no Histórico de Compras
    familyDocRef.collection('historico')
        .orderBy('finishedAt', 'desc')
        .limit(30) // Carrega as últimas 30 compras para ficar leve
        .onSnapshot(snapshot => {
            currentHistory = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            renderHistory();
        });
}

// ============================================
// MODO RESERVA (LOCALSTORAGE DO APARELHO)
// ============================================
function loadFromLocalStorage() {
    currentBudget = parseFloat(localStorage.getItem('familia_budget') || '0');
    currentItems = JSON.parse(localStorage.getItem('familia_items') || '[]');
    currentHistory = JSON.parse(localStorage.getItem('familia_history') || '[]');
    if (currentBudget > 0) {
        document.getElementById('budget-input').value = formatNumberInput(currentBudget);
    }
    refreshUI();
    renderHistory();
}

function saveToLocalStorage() {
    localStorage.setItem('familia_budget', currentBudget.toString());
    localStorage.setItem('familia_items', JSON.stringify(currentItems));
    localStorage.setItem('familia_history', JSON.stringify(currentHistory));
    refreshUI();
    renderHistory();
}

// ============================================
// ORÇAMENTO
// ============================================
function toggleBudgetEdit() {
    const box = document.getElementById('budget-edit-box');
    const isHidden = box.style.display === 'none';
    box.style.display = isHidden ? 'flex' : 'none';
    if (isHidden) document.getElementById('budget-input').focus();
}

function setBudget() {
    const rawVal = document.getElementById('budget-input').value;
    const budget = parseNumberBR(rawVal);

    if (isNaN(budget) || budget < 0) {
        showToast("⚠️ Digite um valor válido!");
        return;
    }

    currentBudget = budget;
    document.getElementById('budget-edit-box').style.display = 'none';

    if (useCloud) {
        familyDocRef.set({ budget: budget }, { merge: true })
            .then(() => showToast("💰 Orçamento atualizado!"))
            .catch(() => showToast("Erro ao salvar orçamento"));
    } else {
        saveToLocalStorage();
        showToast("💰 Orçamento salvo no celular!");
    }
}

// ============================================
// GERENCIAMENTO DE ITENS DA LISTA
// ============================================
function addItem() {
    const nameInput = document.getElementById('item-name');
    const priceInput = document.getElementById('item-price');
    const qtyInput = document.getElementById('item-quantity');

    const name = nameInput.value.trim();
    // Preço é opcional! Se deixar vazio em casa, entra como 0 para preencher no mercado
    const price = priceInput.value.trim() === '' ? 0 : parseNumberBR(priceInput.value);
    const quantity = parseNumberBR(qtyInput.value) || 1;

    if (!name) {
        showToast("✏️ Digite o nome do produto!");
        nameInput.focus();
        return;
    }

    if (isNaN(price) || price < 0 || quantity <= 0) {
        showToast("⚠️ Verifique preço ou quantidade!");
        return;
    }

    const newItem = {
        name: name,
        price: price,
        quantity: quantity,
        checked: price > 0, // Se já pôs preço, provavelmente já pegou na mão!
        createdAt: Date.now()
    };

    // Limpa os campos na hora para agilizar a digitação no mercado
    nameInput.value = '';
    priceInput.value = '';
    qtyInput.value = '1';
    nameInput.focus();

    if (useCloud) {
        familyDocRef.collection('itens').add(newItem)
            .then(() => showToast(`✅ "${name}" na lista!`));
    } else {
        newItem.id = Date.now().toString();
        currentItems.unshift(newItem);
        saveToLocalStorage();
        showToast(`✅ "${name}" adicionado!`);
    }
}

// Marcar ou desmarcar que pegou o item na prateleira
function toggleItemCheck(itemId) {
    const item = currentItems.find(i => i.id === itemId);
    if (!item) return;

    const newChecked = !item.checked;

    // Se marcou como pego mas ainda está sem preço (R$ 0), abre janelinha para pôr o preço!
    if (newChecked && (!item.price || item.price === 0)) {
        openPriceModal(itemId, true);
        return;
    }

    if (useCloud) {
        familyDocRef.collection('itens').doc(itemId).update({ checked: newChecked });
    } else {
        item.checked = newChecked;
        saveToLocalStorage();
    }
}

// Botões rápidos + e - para mudar quantidade
function changeQty(itemId, delta) {
    const item = currentItems.find(i => i.id === itemId);
    if (!item) return;

    const newQty = Math.round((item.quantity + delta) * 100) / 100;
    if (newQty <= 0) {
        deleteItem(itemId);
        return;
    }

    if (useCloud) {
        familyDocRef.collection('itens').doc(itemId).update({ quantity: newQty });
    } else {
        item.quantity = newQty;
        saveToLocalStorage();
    }
}

function deleteItem(itemId) {
    if (useCloud) {
        familyDocRef.collection('itens').doc(itemId).delete();
    } else {
        currentItems = currentItems.filter(i => i.id !== itemId);
        saveToLocalStorage();
    }
    showToast("🗑️ Item removido");
}

// ============================================
// MODAL PARA DIGITAR PREÇO NA PRATELEIRA
// ============================================
let checkOnSave = false;

function openPriceModal(itemId, markCheckedAfter = false) {
    const item = currentItems.find(i => i.id === itemId);
    if (!item) return;

    editingItemId = itemId;
    checkOnSave = markCheckedAfter;

    document.getElementById('modal-item-title').textContent = `🏷️ ${item.name}`;
    document.getElementById('modal-price-input').value = item.price > 0 ? formatNumberInput(item.price) : '';
    document.getElementById('modal-qty-input').value = formatNumberInput(item.quantity);
    document.getElementById('price-modal').style.display = 'flex';

    setTimeout(() => document.getElementById('modal-price-input').focus(), 100);
}

function closePriceModal() {
    editingItemId = null;
    document.getElementById('price-modal').style.display = 'none';
}

function saveModalPrice() {
    if (!editingItemId) return;

    const priceVal = parseNumberBR(document.getElementById('modal-price-input').value) || 0;
    const qtyVal = parseNumberBR(document.getElementById('modal-qty-input').value) || 1;

    const updates = {
        price: Math.max(0, priceVal),
        quantity: Math.max(0.01, qtyVal)
    };

    if (checkOnSave || updates.price > 0) {
        updates.checked = true;
    }

    if (useCloud) {
        familyDocRef.collection('itens').doc(editingItemId).update(updates);
    } else {
        const item = currentItems.find(i => i.id === editingItemId);
        if (item) Object.assign(item, updates);
        saveToLocalStorage();
    }

    closePriceModal();
    showToast("💲 Preço atualizado!");
}

// ============================================
// FINALIZAR COMPRA E HISTÓRICO
// ============================================
async function finishShopping() {
    if (currentItems.length === 0) return;

    const totalSpent = calculateTotal(currentItems);
    if (!confirm(`Finalizar compra no valor de R$ ${formatMoney(totalSpent)} e salvar no Histórico?`)) {
        return;
    }

    const historyRecord = {
        dateStr: new Date().toLocaleString('pt-BR', {
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit'
        }),
        finishedAt: Date.now(),
        totalSpent: totalSpent,
        budgetAtTime: currentBudget,
        itemCount: currentItems.length,
        items: currentItems.map(i => ({
            name: i.name,
            price: i.price || 0,
            quantity: i.quantity || 1
        }))
    };

    if (useCloud) {
        try {
            // Usa um "batch" (pacote único) para salvar o histórico e limpar a lista de uma só vez
            const batch = db.batch();
            const newHistRef = familyDocRef.collection('historico').doc();
            batch.set(newHistRef, historyRecord);

            currentItems.forEach(item => {
                const itemRef = familyDocRef.collection('itens').doc(item.id);
                batch.delete(itemRef);
            });

            await batch.commit();
            showToast("🎉 Compra salva no Histórico!");
            switchTab('history');
        } catch (err) {
            console.error("Erro ao finalizar:", err);
            showToast("Erro ao salvar histórico.");
        }
    } else {
        historyRecord.id = Date.now().toString();
        currentHistory.unshift(historyRecord);
        currentItems = [];
        saveToLocalStorage();
        showToast("🎉 Compra salva no Histórico!");
        switchTab('history');
    }
}

async function clearCurrentList() {
    if (currentItems.length === 0) return;
    if (!confirm("Tem certeza que deseja apagar TODOS os itens da lista atual sem salvar no histórico?")) return;

    if (useCloud) {
        const batch = db.batch();
        currentItems.forEach(item => {
            batch.delete(familyDocRef.collection('itens').doc(item.id));
        });
        await batch.commit();
    } else {
        currentItems = [];
        saveToLocalStorage();
    }
    showToast("🧹 Lista limpa!");
}

// Reaproveitar uma compra antiga para montar a lista do mês rapidinho!
async function reuseHistoryItems(historyId) {
    const record = currentHistory.find(h => h.id === historyId);
    if (!record || !record.items) return;

    if (!confirm(`Copiar os ${record.items.length} itens desta compra para a Lista Atual (com preço zerado para atualizar no mercado)?`)) {
        return;
    }

    if (useCloud) {
        const batch = db.batch();
        record.items.forEach(oldItem => {
            const ref = familyDocRef.collection('itens').doc();
            batch.set(ref, {
                name: oldItem.name,
                price: 0, // Entra zerado porque o preço no mercado muda todo mês
                quantity: oldItem.quantity || 1,
                checked: false,
                createdAt: Date.now()
            });
        });
        await batch.commit();
    } else {
        record.items.forEach(oldItem => {
            currentItems.push({
                id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
                name: oldItem.name,
                price: 0,
                quantity: oldItem.quantity || 1,
                checked: false,
                createdAt: Date.now()
            });
        });
        saveToLocalStorage();
    }

    showToast("🔄 Itens copiados para sua lista!");
    switchTab('list');
}

function deleteHistoryRecord(historyId) {
    if (!confirm("Excluir este registro do histórico?")) return;

    if (useCloud) {
        familyDocRef.collection('historico').doc(historyId).delete();
    } else {
        currentHistory = currentHistory.filter(h => h.id !== historyId);
        saveToLocalStorage();
    }
    showToast("🗑️ Histórico removido");
}

// ============================================
// ATUALIZAÇÃO VISUAL DA TELA (RENDERIZAÇÃO)
// ============================================
function refreshUI() {
    const totalSpent = calculateTotal(currentItems);
    renderItemsList();
    renderTopBudgetBar(totalSpent);
    renderSummaryFooter(totalSpent);
}

function renderItemsList() {
    const listEl = document.getElementById('items-list');
    document.getElementById('item-count').textContent = `(${currentItems.length})`;

    if (currentItems.length === 0) {
        listEl.innerHTML = '<p class="empty-message">Sua lista está vazia. Adicione itens acima! 🛍️</p>';
        return;
    }

    // Deixa os itens que FALTAM pegar no topo, e os já marcados embaixo!
    const sorted = [...currentItems].sort((a, b) => Number(a.checked) - Number(b.checked));

    listEl.innerHTML = sorted.map(item => {
        const subtotal = (item.price || 0) * (item.quantity || 1);
        const hasPrice = item.price && item.price > 0;

        return `
            <div class="item-card ${item.checked ? 'checked' : ''} ${!hasPrice ? 'no-price' : ''}">
                <button class="check-btn" onclick="toggleItemCheck('${item.id}')" title="Marcar no carrinho">
                    ${item.checked ? '✓' : ''}
                </button>

                <div class="item-main" onclick="openPriceModal('${item.id}')">
                    <div class="item-title">${escapeHtml(item.name)}</div>
                    <div class="item-sub">
                        ${hasPrice 
                            ? `${formatNumberInput(item.quantity)} un/kg × R$ ${formatMoney(item.price)}` 
                            : `Qtd: ${formatNumberInput(item.quantity)} • Toque para pôr preço`}
                    </div>
                </div>

                <div class="item-actions">
                    <button class="price-badge ${!hasPrice ? 'empty' : ''}" onclick="openPriceModal('${item.id}')">
                        ${hasPrice ? `R$ ${formatMoney(subtotal)}` : '💲 Pôr preço'}
                    </button>

                    <div class="qty-controls">
                        <button class="btn-mini" onclick="changeQty('${item.id}', -1)">−</button>
                        <button class="btn-mini" onclick="changeQty('${item.id}', 1)">+</button>
                        <button class="btn-mini btn-del" onclick="deleteItem('${item.id}')">🗑️</button>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

function renderTopBudgetBar(spent) {
    document.getElementById('spent-value').textContent = `R$ ${formatMoney(spent)}`;
    const budgetEl = document.getElementById('budget-value');
    const remEl = document.getElementById('remaining-value');
    const progContainer = document.getElementById('progress-container');
    const progBar = document.getElementById('progress-bar');

    remEl.classList.remove('warning', 'danger');
    progBar.classList.remove('warning', 'danger');

    if (currentBudget > 0) {
        const remaining = currentBudget - spent;
        const pct = (spent / currentBudget) * 100;

        budgetEl.textContent = `R$ ${formatMoney(currentBudget)}`;
        remEl.textContent = `R$ ${formatMoney(remaining)}`;
        progContainer.style.display = 'block';
        progBar.style.width = `${Math.min(pct, 100)}%`;

        if (pct >= 100) {
            remEl.classList.add('danger');
            progBar.classList.add('danger');
        } else if (pct >= 80) {
            remEl.classList.add('warning');
            progBar.classList.add('warning');
        }
    } else {
        budgetEl.textContent = "Definir";
        remEl.textContent = "--";
        progContainer.style.display = 'none';
    }
}

function renderSummaryFooter(totalSpent) {
    const checkoutSec = document.getElementById('checkout-section');
    if (currentItems.length === 0) {
        checkoutSec.style.display = 'none';
        return;
    }

    checkoutSec.style.display = 'block';
    const totalUnits = currentItems.reduce((acc, i) => acc + (i.quantity || 1), 0);
    document.getElementById('total-items').textContent = `${formatNumberInput(totalUnits)} itens`;
    document.getElementById('total-value').textContent = `R$ ${formatMoney(totalSpent)}`;
}

function renderHistory() {
    const histEl = document.getElementById('history-list');

    if (currentHistory.length === 0) {
        histEl.innerHTML = '<p class="empty-message">Nenhuma compra finalizada ainda. Quando terminar uma compra, clique em "Finalizar Compra"! 📜</p>';
        return;
    }

    histEl.innerHTML = currentHistory.map(record => {
        const itemsHtml = (record.items || []).map(i => `
            <div class="history-item-row">
                <span>${formatNumberInput(i.quantity)}x ${escapeHtml(i.name)}</span>
                <strong>R$ ${formatMoney((i.price || 0) * (i.quantity || 1))}</strong>
            </div>
        `).join('');

        return `
            <div class="history-card">
                <div class="history-header">
                    <span class="history-date">📅 ${escapeHtml(record.dateStr || '')}</span>
                    <span class="history-total">R$ ${formatMoney(record.totalSpent || 0)}</span>
                </div>
                <div class="item-sub">
                    🛍️ ${record.itemCount || 0} produtos comprados
                    ${record.budgetAtTime > 0 ? ` • Orçamento era R$ ${formatMoney(record.budgetAtTime)}` : ''}
                </div>

                <details class="history-details">
                    <summary>Ver itens e preços pagos</summary>
                    <div style="margin-top: 8px;">${itemsHtml}</div>
                </details>

                <div class="history-footer">
                    <button class="btn-reuse" onclick="reuseHistoryItems('${record.id}')">
                        🔄 Reaproveitar Lista
                    </button>
                    <button class="btn-mini btn-del" onclick="deleteHistoryRecord('${record.id}')" title="Apagar">
                        🗑️
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

// ============================================
// NAVEGAÇÃO ENTRE ABAS E FUNÇÕES AUXILIARES
// ============================================
function switchTab(tab) {
    const isList = tab === 'list';
    document.getElementById('view-list').style.display = isList ? 'block' : 'none';
    document.getElementById('view-history').style.display = isList ? 'none' : 'block';

    document.getElementById('tab-btn-list').classList.toggle('active', isList);
    document.getElementById('tab-btn-history').classList.toggle('active', !isList);
}

function calculateTotal(items) {
    return items.reduce((sum, i) => sum + ((i.price || 0) * (i.quantity || 1)), 0);
}

// Converte tanto "12,90" quanto "12.90" para número sem erro no celular
function parseNumberBR(val) {
    if (typeof val === 'number') return val;
    if (!val) return 0;
    const cleaned = val.toString().replace(',', '.').replace(/[^0-9.-]/g, '');
    return parseFloat(cleaned);
}

function formatMoney(value) {
    return (value || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatNumberInput(value) {
    return Number(value || 0).toString().replace('.', ',');
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text || '';
    return div.innerHTML;
}

let toastTimer = null;
function showToast(msg) {
    const toast = document.getElementById('toast');
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
}

// ============================================
// ATALHOS DE TECLADO AO CARREGAR A PÁGINA
// ============================================
document.addEventListener('DOMContentLoaded', () => {
    initSystem();

    // Enter em qualquer campo do item = adiciona na hora
    ['item-name', 'item-price', 'item-quantity'].forEach(id => {
        document.getElementById(id).addEventListener('keydown', e => {
            if (e.key === 'Enter') addItem();
        });
    });

    document.getElementById('budget-input').addEventListener('keydown', e => {
        if (e.key === 'Enter') setBudget();
    });

    document.getElementById('modal-price-input').addEventListener('keydown', e => {
        if (e.key === 'Enter') saveModalPrice();
    });
});
