// ============================================
// 🔥 CONFIGURAÇÃO DO FIREBASE
// ⚠️ SUBSTITUA OS VALORES ABAIXO PELOS SEUS!
//    (aqueles que você copiou do Firebase Console)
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
// ⚠️ INSTRUÇÕES PARA SUBSTITUIR:
// 
// 1. Abra o arquivo "config-firebase.txt" que você salvou
// 2. Copie os valores de cada campo
// 3. Cole aqui em cima, substituindo os "COLE_...AQUI"
// 
// EXEMPLO de como deve ficar:
// 
// const firebaseConfig = {
//     apiKey: "AIzaSyB1234567890abcdef",
//     authDomain: "lista-compras-familia.firebaseapp.com",
//     projectId: "lista-compras-familia",
//     storageBucket: "lista-compras-familia.appspot.com",
//     messagingSenderId: "123456789012",
//     appId: "1:123456789012:web:abc123def456"
// };
// ============================================

// ============================================
// NÃO MEXA EM NADA A PARTIR DAQUI!
// ============================================

// Inicializar Firebase (ligar a conexão)
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
const auth = firebase.auth();

// Variáveis globais (memória do site)
let currentUser = null;
let userDocRef = null;
let itemsUnsubscribe = null;

// ============================================
// LOGIN E LOGOUT
// ============================================

function login() {
    const provider = new firebase.auth.GoogleAuthProvider();
    auth.signInWithPopup(provider).catch(err => {
        console.error("Erro no login:", err);
        showAlert("Erro ao fazer login. Tente novamente.", "danger");
    });
}

function logout() {
    auth.signOut();
}

// Observa mudanças no login (entrou/saiu)
auth.onAuthStateChanged(user => {
    currentUser = user;
    const loginBtn = document.getElementById('login-btn');
    const logoutBtn = document.getElementById('logout-btn');
    const userName = document.getElementById('user-name');
    
    if (user) {
        // Usuário LOGADO
        loginBtn.style.display = 'none';
        logoutBtn.style.display = 'inline-block';
        userName.textContent = `👤 ${user.displayName || user.email}`;
        
        // Cria referência ao documento do usuário no banco
        userDocRef = db.collection('users').doc(user.uid);
        loadUserData();
    } else {
        // Usuário DESLOGADO
        loginBtn.style.display = 'inline-block';
        logoutBtn.style.display = 'none';
        userName.textContent = '';
        userDocRef = null;
        
        clearInterface();
        showAlert("Faça login para salvar seus dados na nuvem ☁️", "warning");
    }
});

// ============================================
// CARREGAR DADOS DO USUÁRIO
// ============================================

function loadUserData() {
    if (!userDocRef) return;
    
    // Carrega orçamento salvo
    userDocRef.get().then(doc => {
        if (doc.exists) {
            const data = doc.data();
            if (data.budget) {
                document.getElementById('budget-input').value = data.budget;
                updateBudgetDisplay(data.budget, data.totalSpent || 0);
            }
        }
    });
    
    // Para de ouvir mudanças antigas (evita duplicado)
    if (itemsUnsubscribe) itemsUnsubscribe();
    
    // Ouve mudanças na lista de itens EM TEMPO REAL
    itemsUnsubscribe = userDocRef.collection('items')
        .orderBy('timestamp', 'desc')
        .onSnapshot(snapshot => {
            const items = [];
            let totalSpent = 0;
            
            snapshot.forEach(doc => {
                const item = doc.data();
                item.id = doc.id;
                items.push(item);
                totalSpent += (item.price * (item.quantity || 1));
            });
            
            renderItems(items);
            updateSummary(items, totalSpent);
            
            // Atualiza orçamento também
            userDocRef.get().then(doc => {
                if (doc.exists && doc.data().budget) {
                    updateBudgetDisplay(doc.data().budget, totalSpent);
                }
            });
        });
}

// ============================================
// ORÇAMENTO
// ============================================

function setBudget() {
    const budgetInput = document.getElementById('budget-input');
    const budget = parseFloat(budgetInput.value);
    
    if (isNaN(budget) || budget <= 0) {
        showAlert("Por favor, insira um valor válido para o orçamento!", "warning");
        return;
    }
    
    // Se não está logado, salva no navegador (modo offline)
    if (!currentUser) {
        localStorage.setItem('budget', budget);
        updateBudgetDisplay(budget, 0);
        showAlert("Orçamento definido (modo offline). Faça login para salvar na nuvem!", "success");
        return;
    }
    
    // Salva no Firebase
    userDocRef.set({ budget: budget }, { merge: true })
        .then(() => {
            showAlert(`Orçamento de R$ ${formatMoney(budget)} definido!`, "success");
            document.getElementById('budget-display').style.display = 'grid';
            document.getElementById('progress-container').style.display = 'block';
        })
        .catch(err => {
            console.error("Erro ao salvar orçamento:", err);
            showAlert("Erro ao salvar. Tente novamente.", "danger");
        });
}

function updateBudgetDisplay(budget, spent) {
    const remaining = budget - spent;
    const percentage = budget > 0 ? (spent / budget) * 100 : 0;
    
    // Atualiza os números na tela
    document.getElementById('budget-value').textContent = `R$ ${formatMoney(budget)}`;
    document.getElementById('spent-value').textContent = `R$ ${formatMoney(spent)}`;
    
    const remainingEl = document.getElementById('remaining-value');
    remainingEl.textContent = `R$ ${formatMoney(remaining)}`;
    
    // Muda cor conforme o dinheiro vai acabando
    remainingEl.classList.remove('warning', 'danger');
    if (remaining <= budget * 0.1) {
        remainingEl.classList.add('danger');
    } else if (remaining <= budget * 0.3) {
        remainingEl.classList.add('warning');
    }
    
    // Atualiza barra de progresso
    const progressBar = document.getElementById('progress-bar');
    const progressText = document.getElementById('progress-text');
    
    progressBar.style.width = `${Math.min(percentage, 100)}%`;
    progressText.textContent = `${percentage.toFixed(1)}% usado`;
    
    // Muda cor da barra
    progressBar.classList.remove('warning', 'danger');
    if (percentage >= 100) {
        progressBar.classList.add('danger');
        showAlert("🚨 ATENÇÃO: Você ultrapassou o orçamento!", "danger");
    } else if (percentage >= 80) {
        progressBar.classList.add('danger');
        showAlert("⚠️ Cuidado! Você já usou mais de 80% do orçamento!", "warning");
    } else if (percentage >= 60) {
        progressBar.classList.add('warning');
        showAlert("💡 Atenção: Você já usou mais de 60% do orçamento.", "warning");
    } else {
        hideAlert();
    }
    
    document.getElementById('budget-display').style.display = 'grid';
    document.getElementById('progress-container').style.display = 'block';
}

// ============================================
// ITENS DA LISTA
// ============================================

function addItem() {
    const nameInput = document.getElementById('item-name');
    const priceInput = document.getElementById('item-price');
    const qtyInput = document.getElementById('item-quantity');
    
    const name = nameInput.value.trim();
    const price = parseFloat(priceInput.value);
    const quantity = parseInt(qtyInput.value) || 1;
    
    // Validações
    if (!name) {
        showAlert("Digite o nome do item!", "warning");
        return;
    }
    if (isNaN(price) || price <= 0) {
        showAlert("Digite um valor válido!", "warning");
        return;
    }
    
    // Cria o objeto do item
    const item = {
        name: name,
        price: price,
        quantity: quantity,
        total: price * quantity,
        timestamp: firebase.firestore.FieldValue.serverTimestamp()
    };
    
    // Se não está logado, salva no navegador
    if (!currentUser) {
        let items = JSON.parse(localStorage.getItem('items') || '[]');
        item.id = Date.now().toString();
        item.timestamp = new Date().toISOString();
        items.push(item);
        localStorage.setItem('items', JSON.stringify(items));
        
        loadLocalItems();
        
        // Limpa os campos
        nameInput.value = '';
        priceInput.value = '';
        qtyInput.value = '1';
        showAlert("Item adicionado (modo offline)!", "success");
        return;
    }
    
    // Salva no Firebase
    userDocRef.collection('items').add(item)
        .then(() => {
            nameInput.value = '';
            priceInput.value = '';
            qtyInput.value = '1';
            showAlert(`"${name}" adicionado com sucesso!`, "success");
        })
        .catch(err => {
            console.error("Erro ao adicionar item:", err);
            showAlert("Erro ao adicionar item.", "danger");
        });
}

function deleteItem(itemId) {
    // Modo offline
    if (!currentUser) {
        let items = JSON.parse(localStorage.getItem('items') || '[]');
        items = items.filter(i => i.id !== itemId);
        localStorage.setItem('items', JSON.stringify(items));
        loadLocalItems();
        showAlert("Item removido!", "success");
        return;
    }
    
    // Firebase
    userDocRef.collection('items').doc(itemId).delete()
        .then(() => showAlert("Item removido!", "success"))
        .catch(err => {
            console.error("Erro ao remover:", err);
            showAlert("Erro ao remover item.", "danger");
        });
}

function renderItems(items) {
    const listEl = document.getElementById('items-list');
    const countEl = document.getElementById('item-count');
    
    countEl.textContent = `(${items.length})`;
    
    if (items.length === 0) {
        listEl.innerHTML = '<p class="empty-message">Nenhum item adicionado ainda. Comece a comprar! 🛍️</p>';
        return;
    }
    
    listEl.innerHTML = items.map(item => `
        <div class="item-card">
            <div class="item-info">
                <h3>${escapeHtml(item.name)}</h3>
                <div class="item-details">
                    ${item.quantity > 1 ? `${item.quantity} x R$ ${formatMoney(item.price)}` : ''}
                </div>
            </div>
            <div class="item-price">
                <span class="price">R$ ${formatMoney(item.total || item.price)}</span>
                <button onclick="deleteItem('${item.id}')">🗑️ Remover</button>
            </div>
        </div>
    `).join('');
}

function loadLocalItems() {
    const items = JSON.parse(localStorage.getItem('items') || '[]');
    let totalSpent = items.reduce((sum, item) => sum + (item.total || item.price * (item.quantity || 1)), 0);
    
    renderItems(items);
    updateSummary(items, totalSpent);
    
    const budget = parseFloat(localStorage.getItem('budget') || 0);
    if (budget > 0) {
        updateBudgetDisplay(budget, totalSpent);
    }
}

// ============================================
// RESUMO (cards no final)
// ============================================

function updateSummary(items, totalSpent) {
    const totalItems = items.reduce((sum, item) => sum + (item.quantity || 1), 0);
    const avgValue = totalItems > 0 ? totalSpent / totalItems : 0;
    
    document.getElementById('total-items').textContent = totalItems;
    document.getElementById('total-value').textContent = `R$ ${formatMoney(totalSpent)}`;
    document.getElementById('avg-value').textContent = `R$ ${formatMoney(avgValue)}`;
}

// ============================================
// UTILITÁRIOS (funções auxiliares)
// ============================================

function formatMoney(value) {
    return value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function showAlert(message, type) {
    const alertBox = document.getElementById('alert-box');
    alertBox.textContent = message;
    alertBox.className = `alert ${type}`;
    alertBox.style.display = 'block';
    
    if (type === 'success') {
        setTimeout(() => hideAlert(), 5000);
    }
}

function hideAlert() {
    document.getElementById('alert-box').style.display = 'none';
}

function clearInterface() {
    document.getElementById('items-list').innerHTML = '<p class="empty-message">Faça login para ver seus itens ☁️</p>';
    document.getElementById('item-count').textContent = '(0)';
    document.getElementById('total-items').textContent = '0';
    document.getElementById('total-value').textContent = 'R$ 0,00';
    document.getElementById('avg-value').textContent = 'R$ 0,00';
    document.getElementById('budget-display').style.display = 'none';
    document.getElementById('progress-container').style.display = 'none';
    hideAlert();
}

// ============================================
// INICIALIZAÇÃO (quando a página carrega)
// ============================================

document.addEventListener('DOMContentLoaded', () => {
    // Carrega itens do modo offline
    if (!currentUser) {
        loadLocalItems();
    }
    
    // Apertar Enter no campo de preço = adicionar item
    document.getElementById('item-price').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') addItem();
    });
    
    // Apertar Enter no orçamento = definir orçamento
    document.getElementById('budget-input').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') setBudget();
    });
});