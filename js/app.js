class App {
    #cart = new Cart();
    #history = new OrderHistory();
    #currentCategory = null;
    #errorEl;
    #emptyEl;

    constructor() {
        this.#createStatusElements();
        this.#bindEvents();
        this.#renderCart();
        this.#loadCategories();
    }

    #createStatusElements() {
        const main = document.querySelector('.main');
        const grid = document.getElementById('menuGrid');

        this.#errorEl = document.createElement('div');
        this.#errorEl.className = 'error-message hidden';
        this.#errorEl.innerHTML = `
            <p>טעינת המנות נכשלה. בדוק את החיבור ונסה שנית.</p>
            <button id="retryBtn">נסה שנית</button>
        `;
        main.insertBefore(this.#errorEl, grid);

        this.#emptyEl = document.createElement('div');
        this.#emptyEl.className = 'empty-state hidden';
        this.#emptyEl.innerHTML = '<p>לא נמצאו מנות.</p>';
        main.insertBefore(this.#emptyEl, grid);
    }

    // טעינת נתונים

    async #loadCategories() {
        try {
            const HIDDEN_CATEGORIES = new Set(['Pork', 'Goat']);
            const all = (await MealAPI.getCategories())
                .filter(({ strCategory }) => !HIDDEN_CATEGORIES.has(strCategory));
            const categories = [
                ...all.filter(({ strCategory }) => strCategory === 'Breakfast'),
                ...all.filter(({ strCategory }) => strCategory === 'Starter'),
                ...all.filter(({ strCategory }) => !['Breakfast', 'Starter', 'Dessert'].includes(strCategory)),
                ...all.filter(({ strCategory }) => strCategory === 'Dessert'),
            ];
            this.#renderCategories(categories);
            if (categories.length > 0) {
                await this.#loadByCategory(categories[0].strCategory);
                document.querySelector('.category-btn')?.classList.add('active');
            }
        } catch {
            this.#showError();
        }
    }

    async #loadByCategory(category) {
        this.#currentCategory = category;
        document.getElementById('sectionTitle').textContent = Translator.category(category);
        document.getElementById('searchInput').value = '';
        this.#setLoading(true);
        try {
            const meals = await MealAPI.getMealsByCategory(category);
            await this.#renderMeals(meals);
        } catch {
            this.#showError();
        } finally {
            this.#setLoading(false);
        }
    }

    async #search(query) {
        if (!query.trim()) {
            if (this.#currentCategory) await this.#loadByCategory(this.#currentCategory);
            return;
        }
        document.getElementById('sectionTitle').textContent = `תוצאות עבור "${query}"`;
        document.querySelectorAll('.category-btn').forEach(b => b.classList.remove('active'));
        this.#setLoading(true);
        try {
            const englishQuery = await Translator.toEnglish(query);

            const [byName, byCategory, byIngredient] = await Promise.all([
                MealAPI.searchMeals(englishQuery),
                MealAPI.searchByCategory(englishQuery),
                MealAPI.searchByIngredient(englishQuery),
            ]);

            const seen = new Set();
            const merged = [...byName, ...byCategory, ...byIngredient].filter(m => {
                if (seen.has(m.idMeal)) return false;
                seen.add(m.idMeal);
                return true;
            });

            await this.#renderMeals(merged);
        } catch {
            this.#showError();
        } finally {
            this.#setLoading(false);
        }
    }

    // רינדור

    #renderCategories(categories) {
        const container = document.getElementById('categoriesInner');
        container.innerHTML = categories.map(({ strCategory, strCategoryThumb }) => `
            <button class="category-btn" data-category="${strCategory}">
                <img src="${strCategoryThumb}" alt="${strCategory}" class="category-img">
                <span>${Translator.category(strCategory)}</span>
            </button>
        `).join('');

        container.addEventListener('click', async (e) => {
            const btn = e.target.closest('.category-btn');
            if (!btn) return;
            document.querySelectorAll('.category-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            await this.#loadByCategory(btn.dataset.category);
        });
    }

    async #renderMeals(meals) {
        const grid = document.getElementById('menuGrid');

        if (!meals || meals.length === 0) {
            grid.innerHTML = '';
            this.#emptyEl.classList.remove('hidden');
            return;
        }
        this.#emptyEl.classList.add('hidden');

        const names = await Translator.batch(meals.map(m => m.strMeal));
        grid.innerHTML = meals.map((meal, i) => this.#mealCardHTML(meal, names[i])).join('');

        grid.querySelectorAll('.add-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const { id, name, image, price } = btn.dataset;
                this.#cart.add({ id, name, image, price: parseFloat(price) });
                this.#renderCart();
                this.#toast(`${name} נוסף לעגלה`);
            });
        });

        grid.querySelectorAll('.meal-card').forEach(card => {
            card.addEventListener('click', () => this.#openMealModal(card.dataset.id));
        });
    }

    #mealCardHTML({ idMeal, strMeal, strMealThumb }, displayName) {
        const price = MealAPI.generatePrice(idMeal);
        return `
            <div class="meal-card" data-id="${idMeal}">
                <div class="meal-image-wrapper">
                    <img src="${strMealThumb}" alt="${displayName}" class="meal-image" loading="lazy">
                </div>
                <div class="meal-info">
                    <h3 class="meal-name">${displayName}</h3>
                    <div class="meal-footer">
                        <button class="add-btn"
                            data-id="${idMeal}"
                            data-name="${displayName}"
                            data-image="${strMealThumb}"
                            data-price="${price}">
                            הוסף +
                        </button>
                        <span class="meal-price">₪${price}</span>
                    </div>
                </div>
            </div>
        `;
    }

    async #openMealModal(id) {
        const modal   = document.getElementById('mealModal');
        const content = document.getElementById('mealModalContent');
        content.innerHTML = '<div class="modal-loading"><div class="spinner"></div></div>';
        modal.classList.remove('hidden');

        try {
            const meal = await MealAPI.getMealById(id);
            if (!meal) throw new Error();
            const price = MealAPI.generatePrice(meal.idMeal);

            const [displayName, displayCategory] = await Promise.all([
                Translator.text(meal.strMeal),
                Promise.resolve(Translator.category(meal.strCategory)),
            ]);

            const ingredients = Array.from({ length: 20 }, (_, i) => i + 1)
                .map(i => ({ name: meal[`strIngredient${i}`], measure: meal[`strMeasure${i}`] }))
                .filter(({ name }) => name?.trim());

            const translatedIngredients = await Translator.batch(ingredients.map(({ name }) => name));

            content.innerHTML = `
                <div class="modal-meal">
                    <img src="${meal.strMealThumb}" alt="${displayName}" class="modal-meal-image">
                    <div class="modal-meal-details">
                        <h2>${displayName}</h2>
                        <p class="modal-category">${displayCategory} · ${meal.strArea}</p>
                        <p class="modal-price">₪${price}</p>
                        <h4>מרכיבים</h4>
                        <ul class="ingredients-list">
                            ${ingredients.map(({ measure }, i) => `<li>${measure} ${translatedIngredients[i]}</li>`).join('')}
                        </ul>
                        <button class="add-btn modal-add-btn"
                            data-id="${meal.idMeal}"
                            data-name="${displayName}"
                            data-image="${meal.strMealThumb}"
                            data-price="${price}">
                            הוסף לעגלה — ₪${price}
                        </button>
                    </div>
                </div>
            `;

            content.querySelector('.modal-add-btn').addEventListener('click', () => {
                this.#cart.add({ id: meal.idMeal, name: displayName, image: meal.strMealThumb, price });
                this.#renderCart();
                this.#toast(`${displayName} נוסף לעגלה`);
                modal.classList.add('hidden');
            });
        } catch {
            content.innerHTML = '<p class="modal-error">טעינת פרטי המנה נכשלה.</p>';
        }
    }

    #renderCart() {
        const { items, total, count } = this.#cart;
        document.getElementById('cartCount').textContent   = count;
        document.getElementById('totalAmount').textContent = `₪${total}`;

        const cartItems  = document.getElementById('cartItems');
        const cartEmpty  = document.getElementById('cartEmpty');
        const cartFooter = document.getElementById('cartFooter');

        if (items.length === 0) {
            cartItems.innerHTML = '';
            cartEmpty.classList.remove('hidden');
            cartFooter.classList.add('hidden');
            return;
        }

        cartEmpty.classList.add('hidden');
        cartFooter.classList.remove('hidden');

        cartItems.innerHTML = items.map(({ id, name, image, price, quantity }) => `
            <div class="cart-item">
                <img src="${image}" alt="${name}" class="cart-item-image">
                <div class="cart-item-details">
                    <p class="cart-item-name">${name}</p>
                    <p class="cart-item-price">₪${price * quantity}</p>
                </div>
                <div class="cart-item-controls">
                    <button class="qty-btn" data-action="dec" data-id="${id}">−</button>
                    <span class="qty-value">${quantity}</span>
                    <button class="qty-btn" data-action="inc" data-id="${id}">+</button>
                </div>
                <button class="remove-btn" data-id="${id}">🗑</button>
            </div>
        `).join('');

        cartItems.querySelectorAll('.qty-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const { action, id } = btn.dataset;
                const item = this.#cart.items.find(i => i.id === id);
                if (!item) return;
                this.#cart.setQuantity(id, item.quantity + (action === 'inc' ? 1 : -1));
                this.#renderCart();
            });
        });

        cartItems.querySelectorAll('.remove-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this.#cart.remove(btn.dataset.id);
                this.#renderCart();
            });
        });
    }

    // תשלום

    #openCheckoutModal() {
        const { items, total } = this.#cart;
        if (items.length === 0) return;

        document.getElementById('orderSummary').innerHTML = `
            <h4>סיכום הזמנה</h4>
            ${items.map(({ name, quantity, price }) => `
                <div class="summary-item">
                    <span>${name} × ${quantity}</span>
                    <span>₪${price * quantity}</span>
                </div>
            `).join('')}
            <div class="summary-total">
                <strong>סה"כ</strong>
                <strong>₪${total}</strong>
            </div>
        `;
        document.getElementById('checkoutModal').classList.remove('hidden');
    }

    #placeOrder() {
        const name    = document.getElementById('customerName').value.trim();
        const phone   = document.getElementById('customerPhone').value.trim();
        const address = document.getElementById('customerAddress').value.trim();

        const STATUSES    = ['עסק אישר', 'בהכנה', 'נשלח', 'התקבל'];
        const status      = STATUSES[Math.floor(Math.random() * STATUSES.length)];
        const arrivalTime = Math.floor(Math.random() * 31) + 20;

        this.#history.add({ name, phone, address, items: this.#cart.items, total: this.#cart.total, status, arrivalTime });
        this.#cart.clear();
        this.#renderCart();
        this.#toggleCart(false);
        document.getElementById('checkoutModal').classList.add('hidden');
        document.getElementById('checkoutForm').reset();
        this.#toast('ההזמנה בוצעה בהצלחה! 🎉');
    }

    // היסטוריה

    #openHistoryModal() {
        const orders = this.#history.all;
        const list   = document.getElementById('historyList');

        const STATUS_CLASS = {
            'עסק אישר': 'status-confirmed',
            'בהכנה':    'status-preparing',
            'נשלח':     'status-sent',
            'התקבל':    'status-received',
        };

        list.innerHTML = orders.length === 0
            ? '<p class="no-history">אין הזמנות עדיין.</p>'
            : orders.map(order => `
                <div class="history-item">
                    <div class="history-item-header">
                        <span class="history-date">${order.date}</span>
                        <span class="history-total">₪${order.total}</span>
                    </div>
                    <p class="history-name">${order.name} · ${order.address}</p>
                    <div class="history-meta">
                        <span class="order-status ${STATUS_CLASS[order.status]}">${order.status}</span>
                        <span class="arrival-time">⏱ ${order.arrivalTime} דקות</span>
                    </div>
                    <ul class="history-meals">
                        ${order.items.map(({ name, quantity, image }) => `
                            <li class="history-meal-item">
                                <img src="${image}" alt="${name}" class="history-meal-img">
                                <span>${name} × ${quantity}</span>
                            </li>
                        `).join('')}
                    </ul>
                </div>
            `).join('');

        document.getElementById('historyModal').classList.remove('hidden');
    }

    // אירועים

    #bindEvents() {
        const $ = id => document.getElementById(id);

        $('cartToggle').addEventListener('click',  () => this.#toggleCart(true));
        $('cartClose').addEventListener('click',   () => this.#toggleCart(false));
        $('cartOverlay').addEventListener('click', () => this.#toggleCart(false));

        $('searchInput').addEventListener('input', debounce(e => this.#search(e.target.value), 400));

        $('mealModalClose').addEventListener('click', () => $('mealModal').classList.add('hidden'));
        $('mealModal').addEventListener('click', e => { if (e.target === e.currentTarget) $('mealModal').classList.add('hidden'); });

        $('checkoutBtn').addEventListener('click',        () => this.#openCheckoutModal());
        $('checkoutModalClose').addEventListener('click', () => $('checkoutModal').classList.add('hidden'));
        $('checkoutModal').addEventListener('click', e => { if (e.target === e.currentTarget) $('checkoutModal').classList.add('hidden'); });
        $('checkoutForm').addEventListener('submit', e => { e.preventDefault(); this.#placeOrder(); });

        $('historyBtn').addEventListener('click',        () => this.#openHistoryModal());
        $('historyModalClose').addEventListener('click', () => $('historyModal').classList.add('hidden'));
        $('historyModal').addEventListener('click', e => { if (e.target === e.currentTarget) $('historyModal').classList.add('hidden'); });

        $('retryBtn').addEventListener('click', () => {
            this.#errorEl.classList.add('hidden');
            this.#loadCategories();
        });
    }

    // פונקציות עזר

    #toggleCart(open) {
        document.getElementById('cartSidebar').classList.toggle('open', open);
        document.getElementById('cartOverlay').classList.toggle('hidden', !open);
    }

    #setLoading(show) {
        document.getElementById('loadingSpinner').classList.toggle('hidden', !show);
        document.getElementById('menuGrid').classList.toggle('hidden', show);
        this.#emptyEl.classList.add('hidden');
        if (show) this.#errorEl.classList.add('hidden');
    }

    #showError() {
        document.getElementById('loadingSpinner').classList.add('hidden');
        document.getElementById('menuGrid').classList.add('hidden');
        this.#errorEl.classList.remove('hidden');
    }

    #toast(message) {
        const el = document.getElementById('toast');
        el.textContent = message;
        el.classList.remove('hidden');
        clearTimeout(this._toastTimer);
        this._toastTimer = setTimeout(() => el.classList.add('hidden'), 3000);
    }
}

new App();
