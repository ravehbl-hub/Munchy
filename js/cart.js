class Cart {
  #items = [];
  #STORAGE_KEY = "restaurant_cart";

  constructor() {
    try {
      const saved = localStorage.getItem(this.#STORAGE_KEY);
      const parsed = saved ? JSON.parse(saved) : [];
      this.#items = Array.isArray(parsed) ? parsed : [];
    } catch {
      this.#items = [];
    }
  }

  add({ id, name, image, price }) {
    const existing = this.#items.find((item) => item.id === id);
    if (existing) {
      existing.quantity++;
    } else {
      this.#items.push({ id, name, image, price, quantity: 1 });
    }
    this.#persist();
  }

  remove(id) {
    this.#items = this.#items.filter((item) => item.id !== id);
    this.#persist();
  }

  setQuantity(id, quantity) {
    if (quantity < 1) {
      this.remove(id);
      return;
    }
    const item = this.#items.find((item) => item.id === id);
    if (item) item.quantity = quantity;
    this.#persist();
  }

  clear() {
    this.#items = [];
    this.#persist();
  }

  get items() {
    return [...this.#items];
  }

  get total() {
    return this.#items.reduce(
      (sum, { price, quantity }) => sum + price * quantity,
      0,
    );
  }

  get count() {
    return this.#items.reduce((sum, { quantity }) => sum + quantity, 0);
  }

  #persist() {
    try {
      localStorage.setItem(this.#STORAGE_KEY, JSON.stringify(this.#items));
    } catch {}
  }
}
