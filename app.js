// ============================================
// 🔥 CONFIGURAÇÃO DO FIREBASE — LISTA COMPRAS FAMÍLIA
// Projeto: lista-compras-familia-6db6a
// Cole a apiKey real deste projeto entre as aspas!
// ============================================
const firebaseConfig = {
  apiKey: "AIzaSyAvV1opvGTfqTUIj9aQfTmBvdCSHbIwe_Y",
  authDomain: "lista-compras-familia-6db6a.firebaseapp.com",
  projectId: "lista-compras-familia-6db6a",
  storageBucket: "lista-compras-familia-6db6a.firebasestorage.app",
  messagingSenderId: "397500365518",
  appId: "1:397500365518:web:699e0d3b6258c551f7ee9f",
  measurementId: "G-7XL0WL3114"
};

let db = null;
let comprasDocRef = null;
let useCloud = false;

let currentItems = [];
let currentHistory = [];
let currentBudget = 0;
let editingItemId = null;
let checkOnSave = false;

// ============================================
// INICIALIZAÇÃO E DIAGNÓSTICO
// ============================================
function initSystem() {
    const cleanKey = (firebaseConfig.apiKey || "").trim();
    const hasValidKey = cleanKey !== "" && cleanKey !== "COLE_SUA_API_KEY_AQUI";

    if (!hasValidKey) {
        fallbackToLocal("📴 Sem Chave (Local)");
        return;
    }

    if (typeof firebase === "undefined") {
        fallbackToLocal("⚠️ SDK Firebase não carregou");
        showToast("Erro: SDK do Firebase não carregou no index.html.");
        return;
    }

    try {
        firebaseConfig.apiKey = cleanKey;
        if (!firebase.apps.length) {
            firebase.initializeApp(firebaseConfig);
        }

        db = firebase.firestore();

        // Persistência offline para manter dados quando o sinal cair no mercado
        db.enablePersistence({ synchronizeTabs: true }).catch(err => {
            console.warn("Persistência offline não ativada:", err && err.code ? err.code : err);
        });

        comprasDocRef = db.collection("compras_familia").doc("lista_atual");
        useCloud = true;
        setSyncBadge("⏳ A ligar à nuvem...", "offline");
        startCloudListeners();
    } catch (err) {
        console.error("Falha ao inicializar Firebase:", err);
        fallbackToLocal("⚠️ Erro Config Firebase");
        showToast(`Erro Firebase: ${err && err.code ? err.code : "verifique a config"}`);
    }
}

function fallbackToLocal(statusText) {
    useCloud = false;
    setSyncBadge(statusText, "offline");
    loadFromLocalStorage();
}

function setSyncBadge(text, stateClass) {
    const badge = document.getElementById("sync-status");
    if (!badge) return;
    badge.textContent = text;
    badge.className = `sync-badge ${stateClass}`;
}

// ============================================
// SINCRONIZAÇÃO EM TEMPO REAL (FIRESTORE)
// ============================================
function startCloudListeners() {
    comprasDocRef.onSnapshot(doc => {
        setSyncBadge("☁️ Compras Online", "online");
        if (doc.exists && doc.data().budget !== undefined) {
            currentBudget = Number(doc.data().budget) || 0;
            const input = document.getElementById("budget-input");
            if (input) input.value = currentBudget > 0 ? formatNumberInput(currentBudget) : "";
            refreshUI();
        } else {
            refreshUI();
        }
    }, err => {
        console.error("Erro no listener do Firestore:", err);
        const code = err && err.code ? err.code : "sem-acesso";
        fallbackToLocal(`⚠️ ${code}`);
        showToast(`Firestore (${code}): confira regras e banco criado.`);
    });

    comprasDocRef.collection("itens")
        .orderBy("createdAt", "desc")
        .onSnapshot(snapshot => {
            currentItems = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            refreshUI();
        }, err => {
            console.error("Erro ao ouvir itens:", err);
        });

    comprasDocRef.collection("historico")
        .orderBy("finishedAt", "desc")
        .limit(30)
        .onSnapshot(snapshot => {
            currentHistory = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            renderHistory();
        }, err => {
            console.error("Erro ao ouvir histórico:", err);
        });
}

// ============================================
// MODO LOCAL (MEMÓRIA DO APARELHO)
// ============================================
function loadFromLocalStorage() {
    currentBudget = parseFloat(localStorage.getItem("compras_budget") || "0") || 0;
    currentItems = JSON.parse(localStorage.getItem("compras_itens") || "[]");
    currentHistory = JSON.parse(localStorage.getItem("compras_historico") || "[]");

    const input = document.getElementById("budget-input");
    if (input && currentBudget > 0) {
        input.value = formatNumberInput(currentBudget);
    }
    refreshUI();
    renderHistory();
}

function saveToLocalStorage() {
    localStorage.setItem("compras_budget", currentBudget.toString());
    localStorage.setItem("compras_itens", JSON.stringify(currentItems));
    localStorage.setItem("compras_historico", JSON.stringify(currentHistory));
    refreshUI();
    renderHistory();
}

// ============================================
// ORÇAMENTO
// ============================================
function toggleBudgetEdit() {
    const box = document.getElementById("budget-edit-box");
    if (!box) return;
    const isHidden = box.style.display === "none";
    box.style.display = isHidden ? "flex" : "none";
    if (isHidden) {
        const input = document.getElementById("budget-input");
        if (input) input.focus();
    }
}

// ============================================
// ORÇAMENTO (exige valor maior que zero)
// ============================================
function setBudget() {
    const input = document.getElementById("budget-input");
    const budget = parseNumberBR(input ? input.value : 0);

    // Impede salvar orçamento vazio, zerado ou negativo
    if (isNaN(budget) || budget <= 0) {
        showToast("⚠️ Digite um orçamento maior que zero!");
        return;
    }

    currentBudget = budget;
    const box = document.getElementById("budget-edit-box");
    if (box) box.style.display = "none";

    // Salva na nuvem se estiver conectado; caso contrário, salva no aparelho
    if (useCloud) {
        comprasDocRef.set({ budget: budget }, { merge: true })
            .then(() => showToast("💰 Orçamento atualizado na nuvem!"))
            .catch(err => {
                console.error("Erro ao salvar orçamento:", err);
                showToast(`Erro ao salvar (${err.code || "nuvem"})`);
            });
    } else {
        saveToLocalStorage();
        showToast("💰 Orçamento salvo no celular!");
    }
}

// ============================================
// ITENS DA LISTA DE COMPRAS
// ============================================
function addItem() {
    const nameInput = document.getElementById("item-name");
    const priceInput = document.getElementById("item-price");
    const qtyInput = document.getElementById("item-quantity");

    const name = nameInput ? nameInput.value.trim() : "";
    const price = (!priceInput || priceInput.value.trim() === "") ? 0 : parseNumberBR(priceInput.value);
    const quantity = parseNumberBR(qtyInput ? qtyInput.value : 1) || 1;

    if (!name) {
        showToast("✏️ Digite o nome do produto!");
        if (nameInput) nameInput.focus();
        return;
    }

    if (isNaN(price) || price < 0 || quantity <= 0) {
        showToast("⚠️ Verifique preço ou quantidade!");
        return;
    }

    const newItem = {
        name,
        price,
        quantity,
        checked: price > 0,
        createdAt: Date.now()
    };

    if (nameInput) nameInput.value = "";
    if (priceInput) priceInput.value = "";
    if (qtyInput) qtyInput.value = "1";
    if (nameInput) nameInput.focus();

    if (useCloud) {
        comprasDocRef.collection("itens").add(newItem)
            .then(() => showToast(`✅ "${name}" adicionado!`))
            .catch(err => {
                console.error("Erro ao adicionar item:", err);
                showToast(`Erro ao adicionar (${err.code || "nuvem"})`);
            });
    } else {
        newItem.id = Date.now().toString() + Math.random().toString(36).slice(2, 5);
        currentItems.unshift(newItem);
        saveToLocalStorage();
        showToast(`✅ "${name}" adicionado!`);
    }
}

function toggleItemCheck(itemId) {
    const item = currentItems.find(i => i.id === itemId);
    if (!item) return;

    const newChecked = !item.checked;
    if (newChecked && (!item.price || item.price === 0)) {
        openPriceModal(itemId, true);
        return;
    }

    if (useCloud) {
        comprasDocRef.collection("itens").doc(itemId).update({ checked: newChecked });
    } else {
        item.checked = newChecked;
        saveToLocalStorage();
    }
}

async function uncheckAllItems() {
    const hasChecked = currentItems.some(i => i.checked);
    if (!hasChecked) {
        showToast("Nenhum item marcado no momento.");
        return;
    }

    if (useCloud) {
        const batch = db.batch();
        currentItems.forEach(item => {
            if (item.checked) {
                batch.update(comprasDocRef.collection("itens").doc(item.id), { checked: false });
            }
        });
        await batch.commit();
    } else {
        currentItems.forEach(i => { i.checked = false; });
        saveToLocalStorage();
    }
    showToast("↩️ Marcações removidas!");
}

function changeQty(itemId, delta) {
    const item = currentItems.find(i => i.id === itemId);
    if (!item) return;

    const newQty = Math.round((item.quantity + delta) * 100) / 100;
    if (newQty <= 0) {
        deleteItem(itemId);
        return;
    }

    if (useCloud) {
        comprasDocRef.collection("itens").doc(itemId).update({ quantity: newQty });
    } else {
        item.quantity = newQty;
        saveToLocalStorage();
    }
}

function deleteItem(itemId) {
    if (useCloud) {
        comprasDocRef.collection("itens").doc(itemId).delete();
    } else {
        currentItems = currentItems.filter(i => i.id !== itemId);
        saveToLocalStorage();
    }
    showToast("🗑️ Item removido");
}

// ============================================
// MODAL DE PREÇO E QUANTIDADE
// ============================================
function openPriceModal(itemId, markCheckedAfter = false) {
    const item = currentItems.find(i => i.id === itemId);
    if (!item) return;

    editingItemId = itemId;
    checkOnSave = markCheckedAfter;

    document.getElementById("modal-item-title").textContent = `🏷️ ${item.name}`;
    document.getElementById("modal-price-input").value = item.price > 0 ? formatNumberInput(item.price) : "";
    document.getElementById("modal-qty-input").value = formatNumberInput(item.quantity);
    document.getElementById("price-modal").style.display = "flex";

    setTimeout(() => document.getElementById("modal-price-input").focus(), 100);
}

function closePriceModal() {
    editingItemId = null;
    document.getElementById("price-modal").style.display = "none";
}

function saveModalPrice() {
    if (!editingItemId) return;

    const priceVal = parseNumberBR(document.getElementById("modal-price-input").value) || 0;
    const qtyVal = parseNumberBR(document.getElementById("modal-qty-input").value) || 1;

    const updates = {
        price: Math.max(0, priceVal),
        quantity: Math.max(0.01, qtyVal)
    };

    if (checkOnSave || updates.price > 0) {
        updates.checked = true;
    }

    if (useCloud) {
        comprasDocRef.collection("itens").doc(editingItemId).update(updates);
    } else {
        const item = currentItems.find(i => i.id === editingItemId);
        if (item) Object.assign(item, updates);
        saveToLocalStorage();
    }

    closePriceModal();
    showToast("💲 Item atualizado!");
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
        dateStr: new Date().toLocaleString("pt-BR", {
            day: "2-digit", month: "2-digit", year: "numeric",
            hour: "2-digit", minute: "2-digit"
        }),
        finishedAt: Date.now(),
        totalSpent,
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
            const batch = db.batch();
            const newHistRef = comprasDocRef.collection("historico").doc();
            batch.set(newHistRef, historyRecord);
            currentItems.forEach(item => batch.delete(comprasDocRef.collection("itens").doc(item.id)));
            await batch.commit();
            showToast("🎉 Compra salva no Histórico!");
            switchTab("history");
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
        switchTab("history");
    }
}

async function clearCurrentList() {
    if (currentItems.length === 0) return;
    if (!confirm("Tem certeza que deseja apagar TODOS os itens da lista atual sem salvar no histórico?")) return;

    if (useCloud) {
        const batch = db.batch();
        currentItems.forEach(item => batch.delete(comprasDocRef.collection("itens").doc(item.id)));
        await batch.commit();
    } else {
        currentItems = [];
        saveToLocalStorage();
    }
    showToast("🧹 Lista limpa!");
}

async function reuseHistoryItems(historyId) {
    const record = currentHistory.find(h => h.id === historyId);
    if (!record || !record.items) return;

    if (!confirm(`Copiar os ${record.items.length} itens desta compra para a Lista Atual (com preço zerado)?`)) {
        return;
    }

    if (useCloud) {
        const batch = db.batch();
        record.items.forEach(oldItem => {
            const ref = comprasDocRef.collection("itens").doc();
            batch.set(ref, {
                name: oldItem.name,
                price: 0,
                quantity: oldItem.quantity || 1,
                checked: false,
                createdAt: Date.now()
            });
        });
        await batch.commit();
    } else {
        record.items.forEach(oldItem => {
            currentItems.unshift({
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
    switchTab("list");
}

function deleteHistoryRecord(historyId) {
    if (!confirm("Excluir este registro do histórico?")) return;

    if (useCloud) {
        comprasDocRef.collection("historico").doc(historyId).delete();
    } else {
        currentHistory = currentHistory.filter(h => h.id !== historyId);
        saveToLocalStorage();
    }
    showToast("🗑️ Histórico removido");
}

// ============================================
// RENDERIZAÇÃO DA TELA
// ============================================
function refreshUI() {
    const totalSpent = calculateTotal(currentItems);
    renderItemsList();
    renderTopBudgetBar(totalSpent);
    renderSummaryFooter(totalSpent);
}

function renderItemsList() {
    const listEl = document.getElementById("items-list");
    const countEl = document.getElementById("item-count");
    if (countEl) countEl.textContent = `(${currentItems.length})`;
    if (!listEl) return;

    if (currentItems.length === 0) {
        listEl.innerHTML = '<p class="empty-message">Sua lista está vazia. Adicione itens acima! 🛍️</p>';
        return;
    }

    const checkedCount = currentItems.filter(i => i.checked).length;
    const sorted = [...currentItems].sort((a, b) => Number(a.checked) - Number(b.checked));

    const toolbarHtml = `
        <div class="list-toolbar">
            <span>🛒 No carrinho: ${checkedCount} de ${currentItems.length}</span>
            ${checkedCount > 0 ? '<button class="btn-link-sm" onclick="uncheckAllItems()">Desmarcar todos</button>' : ""}
        </div>
    `;

    const cardsHtml = sorted.map(item => {
        const subtotal = (item.price || 0) * (item.quantity || 1);
        const hasPrice = item.price && item.price > 0;

        return `
            <div class="item-card ${item.checked ? "checked" : ""} ${!hasPrice ? "no-price" : ""}">
                <button class="check-btn" onclick="toggleItemCheck('${item.id}')" title="Marcar no carrinho">
                    ${item.checked ? "✓" : ""}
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
                    <button class="price-badge ${!hasPrice ? "empty" : ""}" onclick="openPriceModal('${item.id}')">
                        ${hasPrice ? `R$ ${formatMoney(subtotal)}` : "💲 Pôr preço"}
                    </button>

                    <div class="qty-controls">
                        <button class="btn-mini" onclick="changeQty('${item.id}', -1)">−</button>
                        <button class="btn-mini" onclick="changeQty('${item.id}', 1)">+</button>
                        <button class="btn-mini btn-del" onclick="deleteItem('${item.id}')">🗑️</button>
                    </div>
                </div>
            </div>
        `;
    }).join("");

    listEl.innerHTML = toolbarHtml + cardsHtml;
}

function renderTopBudgetBar(spent) {
    document.getElementById("spent-value").textContent = `R$ ${formatMoney(spent)}`;
    const budgetEl = document.getElementById("budget-value");
    const remEl = document.getElementById("remaining-value");
    const progContainer = document.getElementById("progress-container");
    const progBar = document.getElementById("progress-bar");

    remEl.classList.remove("warning", "danger");
    progBar.classList.remove("warning", "danger");

    if (currentBudget > 0) {
        const remaining = currentBudget - spent;
        const pct = (spent / currentBudget) * 100;

        budgetEl.textContent = `R$ ${formatMoney(currentBudget)}`;
        remEl.textContent = `R$ ${formatMoney(remaining)}`;
        progContainer.style.display = "block";
        progBar.style.width = `${Math.min(pct, 100)}%`;

        if (pct >= 100) {
            remEl.classList.add("danger");
            progBar.classList.add("danger");
        } else if (pct >= 80) {
            remEl.classList.add("warning");
            progBar.classList.add("warning");
        }
    } else {
        budgetEl.textContent = "Definir";
        remEl.textContent = "--";
        progContainer.style.display = "none";
    }
}

function renderSummaryFooter(totalSpent) {
    const checkoutSec = document.getElementById("checkout-section");
    if (!checkoutSec) return;
    if (currentItems.length === 0) {
        checkoutSec.style.display = "none";
        return;
    }

    checkoutSec.style.display = "block";
    const totalUnits = currentItems.reduce((acc, i) => acc + (i.quantity || 1), 0);
    document.getElementById("total-items").textContent = `${formatNumberInput(totalUnits)} itens`;
    document.getElementById("total-value").textContent = `R$ ${formatMoney(totalSpent)}`;
}

function renderHistory() {
    const histEl = document.getElementById("history-list");
    if (!histEl) return;

    if (currentHistory.length === 0) {
        histEl.innerHTML = '<p class="empty-message">Nenhuma compra finalizada ainda. Quando terminar uma compra, clique em "Finalizar Compra"! 📜</p>';
        return;
    }

    const totalHistorySpent = currentHistory.reduce((acc, r) => acc + (Number(r.totalSpent) || 0), 0);
    const bannerHtml = `
        <div class="history-summary-banner">
            <div>
                <small>${currentHistory.length} compras registradas</small>
                <span>Total acumulado no histórico</span>
            </div>
            <strong>R$ ${formatMoney(totalHistorySpent)}</strong>
        </div>
    `;

    const cardsHtml = currentHistory.map(record => {
        const itemsHtml = (record.items || []).map(i => `
            <div class="history-item-row">
                <span>${formatNumberInput(i.quantity)}x ${escapeHtml(i.name)}</span>
                <strong>R$ ${formatMoney((i.price || 0) * (i.quantity || 1))}</strong>
            </div>
        `).join("");

        return `
            <div class="history-card">
                <div class="history-header">
                    <span class="history-date">📅 ${escapeHtml(record.dateStr || "")}</span>
                    <span class="history-total">R$ ${formatMoney(record.totalSpent || 0)}</span>
                </div>
                <div class="history-meta">
                    🛍️ ${record.itemCount || 0} produtos comprados
                    ${record.budgetAtTime > 0 ? ` • Orçamento era R$ ${formatMoney(record.budgetAtTime)}` : ""}
                </div>

                <details class="history-details">
                    <summary>▸ Ver itens e preços pagos</summary>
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
    }).join("");

    histEl.innerHTML = bannerHtml + cardsHtml;
}

// ============================================
// NAVEGAÇÃO E UTILITÁRIOS
// ============================================
function switchTab(tab) {
    const isList = tab === "list";
    document.getElementById("view-list").style.display = isList ? "block" : "none";
    document.getElementById("view-history").style.display = isList ? "none" : "block";
    document.getElementById("tab-btn-list").classList.toggle("active", isList);
    document.getElementById("tab-btn-history").classList.toggle("active", !isList);
}

function calculateTotal(items) {
    return items.reduce((sum, i) => sum + ((i.price || 0) * (i.quantity || 1)), 0);
}

function parseNumberBR(val) {
    if (typeof val === "number") return val;
    if (!val) return 0;
    const cleaned = val.toString().replace(",", ".").replace(/[^0-9.-]/g, "");
    return parseFloat(cleaned);
}

function formatMoney(value) {
    return (Number(value) || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatNumberInput(value) {
    return Number(value || 0).toString().replace(".", ",");
}

function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text || "";
    return div.innerHTML;
}

let toastTimer = null;
function showToast(msg) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
}

document.addEventListener("DOMContentLoaded", () => {
    initSystem();

    ["item-name", "item-price", "item-quantity"].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener("keydown", e => {
                if (e.key === "Enter") addItem();
            });
        }
    });

    const budgetInput = document.getElementById("budget-input");
    if (budgetInput) {
        budgetInput.addEventListener("keydown", e => {
            if (e.key === "Enter") setBudget();
        });
    }

    const modalPriceInput = document.getElementById("modal-price-input");
    if (modalPriceInput) {
        modalPriceInput.addEventListener("keydown", e => {
            if (e.key === "Enter") saveModalPrice();
        });
    }
});
