const BASE_URL          = 'https://www.themealdb.com/api/json/v1/1';
const TRANSLATE_URL     = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=he&dt=t&q=';
const TRANSLATE_URL_REV = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=he&tl=en&dt=t&q=';

class MealAPI {
    static async getCategories() {
        const res = await fetch(`${BASE_URL}/categories.php`);
        if (!res.ok) throw new Error('Failed to fetch categories');
        const { categories } = await res.json();
        return categories;
    }

    static async getMealsByCategory(category) {
        const res = await fetch(`${BASE_URL}/filter.php?c=${encodeURIComponent(category)}`);
        if (!res.ok) throw new Error('Failed to fetch meals');
        const { meals } = await res.json();
        return meals ?? [];
    }

    static async searchMeals(query) {
        const res = await fetch(`${BASE_URL}/search.php?s=${encodeURIComponent(query)}`);
        if (!res.ok) throw new Error('Failed to search');
        const { meals } = await res.json();
        return meals ?? [];
    }

    static async searchByCategory(query) {
        try {
            const categories = await MealAPI.getCategories();
            const matching   = categories.filter(({ strCategory }) =>
                strCategory.toLowerCase().includes(query.toLowerCase())
            );
            const groups = await Promise.all(
                matching.map(({ strCategory }) => MealAPI.getMealsByCategory(strCategory))
            );
            return groups.flat();
        } catch {
            return [];
        }
    }

    static async searchByIngredient(query) {
        try {
            const res = await fetch(`${BASE_URL}/filter.php?i=${encodeURIComponent(query)}`);
            if (!res.ok) return [];
            const { meals } = await res.json();
            return meals ?? [];
        } catch {
            return [];
        }
    }

    static async getMealById(id) {
        const res = await fetch(`${BASE_URL}/lookup.php?i=${id}`);
        if (!res.ok) throw new Error('Failed to fetch meal');
        const { meals } = await res.json();
        return meals?.[0] ?? null;
    }

    static generatePrice(mealId) {
        return (parseInt(mealId) % 30) + 10;
    }
}

const CATEGORY_HE = {
    Beef:          'בקר',
    Chicken:       'עוף',
    Dessert:       'קינוחים',
    Lamb:          'כבש',
    Miscellaneous: 'שונות',
    Pasta:         'פסטה',
    Pork:          'חזיר',
    Seafood:       'פירות ים',
    Side:          'תוספות',
    Starter:       'מנות ראשונות',
    Vegan:         'טבעוני',
    Vegetarian:    'צמחוני',
    Breakfast:     'ארוחת בוקר',
    Goat:          'עז',
};

class Translator {
    static #cache = new Map();

    static category(name) {
        return CATEGORY_HE[name] ?? name;
    }

    static async text(str) {
        if (this.#cache.has(str)) return this.#cache.get(str);
        try {
            const res  = await fetch(TRANSLATE_URL + encodeURIComponent(str));
            const data = await res.json();
            const translated = data[0]?.[0]?.[0] ?? str;
            this.#cache.set(str, translated);
            return translated;
        } catch {
            return str;
        }
    }

    static batch(texts) {
        return Promise.all(texts.map(t => Translator.text(t)));
    }

    static async toEnglish(str) {
        try {
            const res  = await fetch(TRANSLATE_URL_REV + encodeURIComponent(str));
            const data = await res.json();
            return data[0]?.[0]?.[0] ?? str;
        } catch {
            return str;
        }
    }
}

const debounce = (fn, delay) => {
    let timer;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), delay);
    };
};
