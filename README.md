# 🛒 Mercado da Família — Lista de Compras

Aplicação web leve e pensada para uso rápido no celular dentro do supermercado, com sincronização em tempo real via **Firebase Firestore**, controle de orçamento, marcação de itens no carrinho e histórico de compras.

## ✨ Principais Funcionalidades

- **Acesso rápido sem login:** Qualquer pessoa da família abre o link no celular e acompanha a mesma lista compartilhada.
- **Controle de orçamento no topo:** Cabeçalho fixo com valor no carrinho, orçamento definido, saldo restante e barra de progresso com alerta visual ao chegar perto do limite.
- **Planejar em casa e preencher na prateleira:** Permite adicionar itens sem preço e tocar no produto na hora da compra para informar valor e quantidade.
- **Ajuste rápido de quantidade:** Botões diretos de `+` e `-` em cada item e contagem de produtos marcados no carrinho.
- **Histórico de compras:** Ao finalizar uma compra, o registro fica salvo com data, total gasto e lista dos itens comprados, com opção de **reaproveitar lista** para compras futuras.
- **Resiliência offline:** Usa persistência local do navegador/Firestore para continuar operando quando o sinal de internet oscila dentro do mercado.

## 🗂️ Estrutura do Projeto

- `index.html`: Estrutura da interface, cabeçalho fixo, abas (`Lista Atual` e `Histórico`) e modal de edição rápida de preço/quantidade.
- `style.css`: Estilos responsivos com foco em leitura clara e botões confortáveis para uso com uma mão no celular.
- `app.js`: Integração com o Firebase, cálculos de orçamento/totais, gerenciamento da lista, histórico e modo de fallback local.
- `firestore.rules`: Regras de segurança do Cloud Firestore.
- `firestore.indexes.json` e `firebase.json`: Configurações auxiliares do Firebase.
- `README.md`: Documentação do projeto.

## ⚙️ Como Configurar e Publicar

1. **Firebase Console:**
   - Acesse o projeto **`lista-compras-familia`** (`lista-compras-familia-6db6a`).
   - Certifique-se de que o **Firestore Database** esteja criado e publique as regras na aba **Regras**.
2. **Configuração no `app.js`:**
   - Em **Configurações do projeto > Seus apps**, copie a `apiKey` do aplicativo Web e preencha no objeto `firebaseConfig` dentro de `app.js`.
   - *(Boa prática)* Se o repositório for público, restrinja a chave de API no Google Cloud Console aos domínios autorizados (como `weverton083.github.io`).
3. **Publicação:**
   - Hospede os arquivos via **GitHub Pages** (branch `main`, raiz `/`) ou outro serviço de hospedagem estática.
4. **Atalho no celular:**
   - Abra o link no navegador do celular e use **Adicionar à tela inicial** para acessar como atalho rápido.
