class OrderHistory {
  #orders = [];
  #STORAGE_KEY = "restaurant_orders";
  #STATUSES = ['עסק אישר', 'בהכנה', 'נשלח', 'התקבל'];

  constructor() {
    try {
      const saved  = localStorage.getItem(this.#STORAGE_KEY);
      const parsed = saved ? JSON.parse(saved) : [];
      const orders = Array.isArray(parsed) ? parsed : [];

      // הגרנת ערכים לשדות חסרים בהזמנות ישנות
      let needsSave = false;
      this.#orders = orders.map(order => {
        if (order.status && order.arrivalTime) return order;
        needsSave = true;
        return {
          ...order,
          status:      order.status      ?? this.#randomStatus(),
          arrivalTime: order.arrivalTime ?? this.#randomArrivalTime(),
        };
      });

      if (needsSave) this.#persist();
    } catch {
      this.#orders = [];
    }
  }

  add({ name, phone, address, items, total, status, arrivalTime }) {
    const order = {
      id: Date.now(),
      date: new Date().toLocaleString(),
      name,
      phone,
      address,
      items: [...items],
      total,
      status,
      arrivalTime,
    };
    this.#orders.unshift(order);
    this.#persist();
    return order;
  }

  get all() {
    return [...this.#orders];
  }

  #randomStatus() {
    return this.#STATUSES[Math.floor(Math.random() * this.#STATUSES.length)];
  }

  #randomArrivalTime() {
    return Math.floor(Math.random() * 31) + 20;
  }

  #persist() {
    try {
      localStorage.setItem(this.#STORAGE_KEY, JSON.stringify(this.#orders));
    } catch {}
  }
}
