const main = document.querySelector('main');
const status = document.querySelector('#status');
const receiptKey = 'boba-receipt';
const pendingKey = 'boba-pending';
let menu;
let cups = [];
let review;
let pending;
let activeOrder;
let queue;
let poll;
let role;

function el(tag, value, attributes = {}) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  for (const [key, val] of Object.entries(attributes))
    node.setAttribute(key, val);
  return node;
}

function action(label, handler, className = '') {
  const button = el('button', label, { type: 'button', class: className });
  button.addEventListener('click', async () => {
    button.disabled = true;
    status.textContent = '';
    try {
      await handler();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
  return button;
}

async function api(path, method = 'GET', body, key) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (key) headers['Idempotency-Key'] = key;
  const response = await fetch('/api/' + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = response.status === 204 ? null : await response.json();
  if (!response.ok) {
    const error = new Error(result?.error ?? 'Please try again.');
    error.data = result;
    throw error;
  }
  return result;
}

function read(key) {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function save(key, value) {
  if (value === null) sessionStorage.removeItem(key);
  else sessionStorage.setItem(key, JSON.stringify(value));
}

const money = (sen) => 'RM' + (sen / 100).toFixed(2);
const options = {
  Size: ['Regular', 'Large'],
  Sugar: ['No added sugar', 'Less sugar', 'Regular sugar'],
  Ice: ['No ice', 'Less ice', 'Regular ice'],
};

function heading(title) {
  main.replaceChildren(el('h1', title));
}

function label(text, input) {
  const wrapper = el('label', text);
  wrapper.append(input);
  return wrapper;
}

function select(values, value) {
  const input = el('select');
  for (const choice of values) input.append(el('option', choice));
  input.value = value;
  return input;
}

function showMenu() {
  heading('Bubble tea menu');
  const list = el('div', undefined, { class: 'menu' });
  for (const drink of menu.drinks) {
    const card = el('article', undefined, { class: 'card drink' });
    if (drink.photo) {
      card.append(
        el('img', undefined, { src: drink.photo, alt: '', loading: 'lazy' }),
      );
    } else {
      card.append(
        el('div', '🧋', { class: 'placeholder', 'aria-hidden': 'true' }),
      );
    }
    const title = el('div');
    title.append(
      el('h2', drink.name),
      el(
        'p',
        'Regular ' + money(drink.regular) + ' · Large ' + money(drink.large),
      ),
    );
    const add = action(drink.available ? 'Add cup' : 'Sold out', () =>
      editCup(drink),
    );
    add.disabled = !drink.available || cups.length >= 30;
    card.append(title, add);
    list.append(card);
  }
  main.append(list);
  if (!cups.length) return;
  const cart = el('section');
  cart.append(el('h2', 'Your cups'));
  for (const [index, cup] of cups.entries()) {
    const name =
      menu.drinks.find((item) => item.id === cup.drinkId)?.name ?? cup.drinkId;
    const row = el('div', undefined, { class: 'cart-row' });
    row.append(
      el('span', name + ' · ' + cup.size),
      action('Edit', () =>
        editCup(
          menu.drinks.find((item) => item.id === cup.drinkId),
          index,
        ),
      ),
      action('Remove', () => {
        cups.splice(index, 1);
        showMenu();
      }),
    );
    cart.append(row);
  }
  main.append(cart, action('Review order', getReview, 'primary sticky'));
}

function editCup(drink, index) {
  const cup = cups[index] ?? {
    drinkId: drink.id,
    size: 'Regular',
    sugar: 'Regular sugar',
    ice: 'Regular ice',
    toppingIds: [],
  };
  heading(drink.name);
  const panel = el('div', undefined, { class: 'card stack' });
  const fields = {};
  for (const [name, values] of Object.entries(options)) {
    const key = name.toLowerCase();
    fields[key] = select(values, cup[key]);
    panel.append(label(name, fields[key]));
  }
  const toppings = el('fieldset');
  toppings.append(el('legend', 'Toppings'));
  const boxes = new Map();
  for (const topping of menu.toppings) {
    const box = el('input', undefined, { type: 'checkbox' });
    box.checked = cup.toppingIds.includes(topping.id) && topping.available;
    box.disabled = !topping.available;
    boxes.set(topping.id, box);
    toppings.append(
      label(
        topping.name +
          ' · ' +
          (topping.available ? money(topping.price) : 'Sold out'),
        box,
      ),
    );
  }
  panel.append(toppings);
  main.append(
    panel,
    action('Cancel', showMenu),
    action(
      index === undefined ? 'Add to order' : 'Save cup',
      () => {
        const edited = {
          drinkId: drink.id,
          size: fields.size.value,
          sugar: fields.sugar.value,
          ice: fields.ice.value,
          toppingIds: [...boxes]
            .filter(([, box]) => box.checked)
            .map(([id]) => id),
        };
        if (index === undefined) cups.push(edited);
        else cups[index] = edited;
        showMenu();
      },
      'primary sticky',
    ),
  );
}

function itemisation(order) {
  const section = el('section', undefined, { class: 'stack' });
  for (const line of order.lines) {
    const item = el('article', undefined, { class: 'card' });
    item.append(
      el(
        'h2',
        line.quantity +
          ' × ' +
          line.name +
          (line.available ? '' : ' · Sold out'),
      ),
      el('p', line.size + ' · ' + line.sugar + ' · ' + line.ice),
      el('p', line.size + ' base ' + money(line.base)),
    );
    for (const topping of line.toppings) {
      item.append(
        el(
          'p',
          topping.name +
            ' · ' +
            (topping.available ? money(topping.price) : 'Sold out'),
        ),
      );
    }
    item.append(el('strong', 'Cup total ' + money(line.total)));
    section.append(item);
  }
  section.append(
    el('p', 'Total payable at the counter', { class: 'total-label' }),
    el('strong', money(order.total), { class: 'total' }),
  );
  return section;
}

async function getReview() {
  review = await api('quotes', 'POST', { cups });
  showReview();
}

function showReview() {
  heading('Review your order');
  main.append(itemisation(review));
  if (!pending) main.append(action('Edit cups', showMenu));
  const submit = action(
    pending ? 'Retry submission' : 'Submit order',
    submitOrder,
    'primary sticky',
  );
  submit.disabled = !review.available;
  main.append(submit);
}

async function submitOrder() {
  pending ??= { key: crypto.randomUUID(), cups, review };
  save(pendingKey, pending);
  try {
    const receipt = await api(
      'orders',
      'POST',
      { cups: pending.cups, token: pending.review.token },
      pending.key,
    );
    save(receiptKey, receipt);
    save(pendingKey, null);
    pending = null;
    showReceipt(receipt);
  } catch (error) {
    if (error.data?.code === 'review_required') {
      pending = null;
      save(pendingKey, null);
      review = error.data.quote;
      showReview();
      menu = await api('menu');
    } else {
      showReview();
    }
    throw error;
  }
}

function showReceipt(receipt) {
  heading('Order ' + receipt.number);
  main.append(
    el('p', 'Show this order number at the counter to pay and collect.'),
    itemisation(receipt),
    action(
      'Start a new order',
      async () => {
        save(receiptKey, null);
        cups = [];
        menu = await api('menu');
        showMenu();
      },
      'primary sticky',
    ),
  );
}

async function showCounter() {
  if (poll) clearInterval(poll);
  heading('Counter');
  if (!role) {
    const form = el('form', undefined, { class: 'card stack' });
    const selectedRole = select(['Staff', 'Owner'], 'Staff');
    const password = el('input', undefined, {
      type: 'password',
      autocomplete: 'current-password',
      required: '',
    });
    const submit = el('button', 'Sign in', { class: 'primary' });
    form.append(
      label('Role', selectedRole),
      label('Password', password),
      submit,
    );
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      submit.disabled = true;
      status.textContent = '';
      try {
        const payload = {
          role: selectedRole.value.toLowerCase(),
          password: password.value,
        };
        password.value = '';
        ({ role } = await api('session', 'POST', payload));
        await showCounter();
      } catch (error) {
        status.textContent = error.message;
        submit.disabled = false;
      }
    });
    main.append(form);
    return;
  }
  const number = el('input', undefined, {
    inputmode: 'numeric',
    pattern: '[0-9]+',
    type: 'search',
  });
  const search = el('form', undefined, { class: 'cart-row' });
  const open = el('button', 'Find order');
  search.append(label('Order number', number), open);
  search.addEventListener('submit', async (event) => {
    event.preventDefault();
    status.textContent = '';
    if (!/^[1-9][0-9]{0,17}$/.test(number.value.trim())) {
      status.textContent = 'Enter the order number.';
      return;
    }
    try {
      await showOrder(number.value.trim());
    } catch (error) {
      status.textContent = error.message;
    }
  });
  activeOrder = el('section');
  queue = el('div');
  main.append(
    action('Sign out', async () => {
      await api('session', 'DELETE');
      role = null;
      await showCounter();
    }),
    search,
    activeOrder,
    el('h2', 'Submitted orders'),
    queue,
  );
  if (role === 'owner') main.append(action('Edit menu', showOwner));
  await refreshQueue();
  poll = setInterval(() => {
    if (!document.hidden) void refreshQueue();
  }, 5000);
}

async function refreshQueue() {
  const currentQueue = queue;
  if (!currentQueue) return;
  try {
    const orders = await api('staff/orders?status=submitted');
    if (!orders.length)
      currentQueue.replaceChildren(el('p', 'No submitted orders.'));
    else
      currentQueue.replaceChildren(
        ...orders.map((order) =>
          action('Order ' + order.number + ' · ' + money(order.total), () =>
            showOrder(order.number),
          ),
        ),
      );
    delete currentQueue.dataset.refreshError;
  } catch {
    currentQueue.dataset.refreshError =
      'Could not refresh the queue. Retrying…';
  }
}

async function showOrder(number) {
  const order = await api('staff/orders/' + number);
  activeOrder.replaceChildren(
    el('h2', 'Order ' + order.number),
    itemisation(order),
  );
  if (order.collectedAt) {
    activeOrder.append(el('p', 'Collected'));
    return;
  }
  const paid = el('input', undefined, { type: 'checkbox' });
  const handed = el('input', undefined, { type: 'checkbox' });
  const collect = action(
    'Mark collected',
    async () => {
      await api('staff/orders/' + number + '/collect', 'POST', {
        paymentReceived: paid.checked,
        handedOff: handed.checked,
      });
      await showOrder(number);
      await refreshQueue();
    },
    'primary',
  );
  collect.disabled = true;
  const availability = () => {
    collect.disabled = !(paid.checked && handed.checked);
  };
  paid.addEventListener('change', availability);
  handed.addEventListener('change', availability);
  activeOrder.append(
    label('Payment received', paid),
    label('Drinks handed over', handed),
    collect,
  );
}

async function showOwner() {
  const catalog = await api('menu');
  clearInterval(poll);
  heading('Edit menu');
  main.append(action('Back to counter', showCounter));
  for (const [group, items] of Object.entries({
    drinks: catalog.drinks,
    toppings: catalog.toppings,
  })) {
    for (const item of items) {
      const form = el('form', undefined, { class: 'card stack' });
      form.append(el('h2', item.name));
      const available = el('input', undefined, { type: 'checkbox' });
      available.checked = item.available;
      const fields = {};
      const names =
        group === 'drinks'
          ? {
              name: 'Name',
              photo: 'HTTPS photo URL',
              regular: 'Regular price (sen)',
              large: 'Large price (sen)',
            }
          : { price: 'Price (sen)' };
      for (const [key, caption] of Object.entries(names)) {
        const field = el('input', undefined, {
          value: item[key],
          type: key === 'photo' ? 'url' : key === 'name' ? 'text' : 'number',
        });
        fields[key] = field;
        if (key !== 'photo') field.required = true;
        if (field.type === 'number') {
          field.min = '0';
          field.max = '100000';
          field.step = '1';
        }
        form.append(label(caption, field));
      }
      const saveButton = el('button', 'Save ' + item.name, {
        class: 'primary',
      });
      form.append(label('Available', available), saveButton);
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        saveButton.disabled = true;
        status.textContent = '';
        try {
          const payload = Object.fromEntries(
            Object.entries(fields).map(([key, field]) => [
              key,
              field.type === 'number' ? field.valueAsNumber : field.value,
            ]),
          );
          await api('owner/' + group + '/' + item.id, 'PATCH', {
            ...payload,
            available: available.checked,
          });
          status.textContent = 'Menu item saved.';
        } catch (error) {
          status.textContent = error.message;
        } finally {
          saveButton.disabled = false;
        }
      });
      main.append(form);
    }
  }
}

async function start() {
  if (location.pathname === '/counter') {
    ({ role } = await api('session'));
    await showCounter();
    return;
  }
  const receipt = read(receiptKey);
  pending = read(pendingKey);
  if (receipt && !pending) {
    showReceipt(receipt);
  } else if (pending) {
    cups = pending.cups;
    review = pending.review;
    showReview();
    menu = await api('menu');
  } else {
    menu = await api('menu');
    showMenu();
  }
}

start().catch((error) => {
  status.textContent = error.message;
});
