(function () {
  const main = document.getElementById("main-content");
  const sidebar = document.getElementById("sidebar");
  const usersNav = document.getElementById("users-nav");
  const footer = document.getElementById("site-footer");
  const topbarUser = document.getElementById("topbar-user");
  let currentUser = null;
  let dashboardFilter = "all";
  let flashMessage = "";

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(text, className, onClick) {
    const node = element("button", `button ${className || ""}`.trim(), text);
    node.type = "button";
    if (onClick) node.addEventListener("click", onClick);
    return node;
  }

  function link(text, href, className) {
    const node = element("a", className || "", text);
    node.href = href;
    return node;
  }

  function showMessage(container, text, kind = "error") {
    const message = element("div", `${kind}-banner`, text);
    message.setAttribute("role", kind === "error" ? "alert" : "status");
    container.prepend(message);
    return message;
  }

  function showFlash(container) {
    if (flashMessage) {
      showMessage(container, flashMessage, "success");
      flashMessage = "";
    }
  }

  function setLoading(message = "Loading…") {
    main.replaceChildren(element("div", "loading-state", message));
  }

  function updateShell() {
    const loggedIn = Boolean(currentUser);
    sidebar.hidden = !loggedIn;
    footer.hidden = loggedIn;
    topbarUser.textContent = loggedIn ? currentUser.name : "";
    usersNav.hidden = !loggedIn || currentUser.role !== "Admin";
  }

  function setActiveNav(route) {
    document.querySelectorAll("[data-nav]").forEach((item) => item.classList.remove("active"));
    if (route === "dashboard") document.querySelector('[data-nav="dashboard"]').classList.add("active");
    if (route === "contacts/new") document.querySelector('[data-nav="new-contact"]').classList.add("active");
    if (route === "users" || route === "users/new") document.querySelector('[data-nav="users"]').classList.add("active");
  }

  function getRoute() {
    const route = window.location.hash.replace(/^#\/?/, "");
    return route || "dashboard";
  }

  function formatDate(value, includeTime = false) {
    if (!value) return "—";
    const normalized = value.includes("T") ? value : value.replace(" ", "T");
    const date = new Date(normalized);
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat(undefined, includeTime
      ? { dateStyle: "medium", timeStyle: "short" }
      : { dateStyle: "medium" }).format(date);
  }

  function field(labelText, name, options = {}) {
    const wrapper = element("div", `field ${options.full ? "field-full" : ""}`.trim());
    const label = element("label", "", labelText);
    label.htmlFor = name;
    wrapper.append(label);
    let control;
    if (options.choices) {
      control = element("select");
      const placeholder = element("option", "", options.placeholder || "Select an option");
      placeholder.value = "";
      placeholder.disabled = true;
      placeholder.selected = true;
      control.append(placeholder);
      options.choices.forEach((choice) => {
        const option = element("option", "", choice.label);
        option.value = choice.value;
        control.append(option);
      });
    } else if (options.multiline) {
      control = element("textarea");
      control.rows = options.rows || 4;
    } else {
      control = element("input");
      control.type = options.type || "text";
      if (options.autocomplete) control.autocomplete = options.autocomplete;
      if (options.minLength) control.minLength = options.minLength;
    }
    control.id = name;
    control.name = name;
    control.required = options.required !== false;
    if (options.maxLength) control.maxLength = options.maxLength;
    if (options.inputMode) control.inputMode = options.inputMode;
    if (options.pattern) {
      control.pattern = options.pattern;
      control.title = options.patternTitle || "";
    }
    wrapper.append(control, element("span", "field-error"));
    return wrapper;
  }

  function renderFieldErrors(form, errors) {
    Object.entries(errors || {}).forEach(([name, message]) => {
      const control = form.elements.namedItem(name);
      if (!control) return;
      const container = control.closest(".field");
      const hint = container && container.querySelector(".field-error");
      if (hint) hint.textContent = message;
      control.setAttribute("aria-invalid", "true");
    });
  }

  function clearFieldErrors(form) {
    form.querySelectorAll(".field-error").forEach((node) => { node.textContent = ""; });
    form.querySelectorAll("[aria-invalid]").forEach((node) => node.removeAttribute("aria-invalid"));
  }

  function makeHeading(title, action) {
    const heading = element("div", "page-heading");
    heading.append(element("div", "", title));
    heading.firstChild.replaceWith(element("h1", "", title));
    if (action) heading.append(action);
    return heading;
  }

  function renderLogin(errorText = "") {
    updateShell();
    const wrap = element("section", "login-wrap");
    const intro = element("div", "login-intro");
    intro.append(element("h1", "", "Welcome back"), element("p", "", "Sign in to manage your contacts."));
    const card = element("form", "card login-card");
    card.noValidate = false;
    card.append(field("Email address", "email", { type: "email", autocomplete: "email", maxLength: 255 }));
    card.append(field("Password", "password", { type: "password", autocomplete: "current-password" }));
    const submit = element("button", "button", "Login");
    submit.type = "submit";
    card.append(submit);
    wrap.append(intro, card);
    main.replaceChildren(wrap);
    if (errorText) showMessage(card, errorText);

    card.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearFieldErrors(card);
      if (!card.reportValidity()) return;
      submit.disabled = true;
      submit.textContent = "Signing in…";
      try {
        const data = await window.crmApi.post("api/login.php", Object.fromEntries(new FormData(card)));
        currentUser = data.user;
        updateShell();
        window.location.hash = "#/dashboard";
      } catch (error) {
        if (error.errors) renderFieldErrors(card, error.errors);
        showMessage(card, error.message);
      } finally {
        submit.disabled = false;
        submit.textContent = "Login";
      }
    });
  }

  function renderDashboard() {
    setActiveNav("dashboard");
    const heading = makeHeading("Dashboard", link("＋ Add Contact", "#/contacts/new", "button"));
    const page = element("section");
    page.append(heading);
    const filters = element("nav", "filters");
    filters.setAttribute("aria-label", "Filter contacts");
    const filterNames = [
      ["all", "All"],
      ["sales", "Sales Leads"],
      ["support", "Support"],
      ["mine", "Assigned to me"]
    ];
    filterNames.forEach(([value, label]) => {
      const filter = element("button", `filter-link ${dashboardFilter === value ? "active" : ""}`, label);
      filter.type = "button";
      filter.setAttribute("aria-current", dashboardFilter === value ? "page" : "false");
      filter.addEventListener("click", () => {
        if (dashboardFilter === value) return;
        dashboardFilter = value;
        loadDashboard(page);
      });
      filters.append(filter);
    });
    const card = element("div", "card table-wrap");
    page.append(filters, card);
    main.replaceChildren(page);
    showFlash(page);
    loadDashboard(page, card);
  }

  async function loadDashboard(page, existingCard) {
    const card = existingCard || page.querySelector(".table-wrap");
    card.replaceChildren(element("div", "loading-state", "Loading contacts…"));
    try {
      const contacts = await window.crmApi.get(`api/contacts.php?filter=${encodeURIComponent(dashboardFilter)}`);
      if (!contacts.length) {
        card.replaceChildren(element("div", "empty-state", "No contacts found."));
        return;
      }
      const table = element("table");
      const head = element("thead");
      const headerRow = element("tr");
      ["Name", "Email", "Company", "Type", ""].forEach((name) => headerRow.append(element("th", "", name)));
      head.append(headerRow);
      const body = element("tbody");
      contacts.forEach((contact) => {
        const row = element("tr");
        const name = element("td");
        const nameStack = element("div", "contact-name");
        nameStack.append(link(`${contact.title} ${contact.firstname} ${contact.lastname}`, `#/contacts/${contact.id}`));
        name.append(nameStack);
        const type = element("td");
        type.append(element("span", `badge ${contact.type === "Support" ? "badge-support" : "badge-sales"}`, contact.type));
        row.append(name, element("td", "", contact.email), element("td", "", contact.company), type);
        const viewCell = element("td");
        viewCell.append(link("View", `#/contacts/${contact.id}`, "view-link"));
        row.append(viewCell);
        body.append(row);
      });
      table.append(head, body);
      card.replaceChildren(table);
    } catch (error) {
      card.replaceChildren();
      showMessage(page, error.message);
    }
  }

  async function renderNewContact() {
    setActiveNav("contacts/new");
    setLoading("Preparing contact form…");
    try {
      const users = await window.crmApi.get("api/users.php?for=dropdown");
      const form = element("form", "card form-card");
      const grid = element("div", "form-grid");
      grid.append(
        field("Title", "title", { choices: ["Mr", "Mrs", "Ms", "Dr", "Prof"].map((item) => ({ value: item, label: item })) }),
        field("First Name", "firstname", { maxLength: 50, autocomplete: "given-name" }),
        field("Last Name", "lastname", { maxLength: 50, autocomplete: "family-name" }),
        field("Email", "email", { type: "email", maxLength: 255, autocomplete: "email" }),
        field("Telephone", "telephone", {
          type: "tel",
          maxLength: 20,
          autocomplete: "tel",
          pattern: "\\+?[0-9](?:[0-9]| |\\.|-){4,19}",
          patternTitle: "Enter a valid telephone number."
        }),
        field("Company", "company", { maxLength: 100 }),
        field("Type", "type", { choices: ["Sales Lead", "Support"].map((item) => ({ value: item, label: item })) }),
        field("Assigned To", "assigned_to", {
          choices: users.map((user) => ({ value: String(user.id), label: `${user.firstname} ${user.lastname}` }))
        })
      );
      const actions = element("div", "form-actions");
      const submit = element("button", "button", "Save Contact");
      submit.type = "submit";
      actions.append(submit, link("Cancel", "#/dashboard", "button button-secondary"));
      form.append(grid, actions);
      const page = element("section");
      page.append(makeHeading("New Contact"), form);
      main.replaceChildren(page);
      showFlash(page);

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        clearFieldErrors(form);
        if (!form.reportValidity()) return;
        submit.disabled = true;
        try {
          const data = await window.crmApi.post("api/contact_create.php", Object.fromEntries(new FormData(form)));
          flashMessage = "Contact created successfully.";
          window.location.hash = `#/contacts/${data.id}`;
        } catch (error) {
          if (error.errors) renderFieldErrors(form, error.errors);
          showMessage(page, error.message);
        } finally {
          submit.disabled = false;
        }
      });
    } catch (error) {
      main.replaceChildren();
      showMessage(main, error.message);
    }
  }

  async function renderContact(id) {
    setLoading("Loading contact…");
    try {
      const contact = await window.crmApi.get(`api/contact.php?id=${encodeURIComponent(id)}`);
      const page = element("section");
      const heading = element("div", "page-heading");
      const titleArea = element("div");
      titleArea.append(
        element("h1", "", `${contact.title} ${contact.firstname} ${contact.lastname}`),
        element("p", "detail-meta", `Created on ${formatDate(contact.created_at)} by ${contact.created_by_name} · Updated on ${formatDate(contact.updated_at)}`)
      );
      const actions = element("div", "detail-actions");
      actions.append(
        button("Assign to me", "button-secondary", () => updateContact(id, "assign_me")),
        button(contact.type === "Support" ? "Switch to Sales Lead" : "Switch to Support", "button-secondary", () => updateContact(id, "switch_type"))
      );
      heading.append(titleArea, actions);
      const card = element("div", "card detail-card");
      const details = element("dl", "detail-grid");
      [
        ["Email", contact.email],
        ["Telephone", contact.telephone],
        ["Company", contact.company],
        ["Assigned To", contact.assigned_to_name],
        ["Type", contact.type],
        ["Created by", contact.created_by_name]
      ].forEach(([label, value]) => {
        const item = element("div", "detail-item");
        item.append(element("dt", "", label), element("dd", "", value));
        details.append(item);
      });

      const notesTitle = element("div", "section-heading");
      notesTitle.append(element("h2", "", "Notes"));
      const notesList = element("div", "notes-list");
      if (contact.notes.length === 0) {
        notesList.append(element("div", "empty-state card", "No notes yet."));
      } else {
        contact.notes.forEach((note) => {
          const noteNode = element("article", "note");
          const noteMeta = element("div", "note-meta");
          noteMeta.append(element("strong", "", note.author_name), element("span", "", formatDate(note.created_at, true)));
          noteNode.append(noteMeta, element("p", "note-text", note.comment));
          notesList.append(noteNode);
        });
      }

      const noteForm = element("form", "note-form");
      noteForm.append(element("h2", "", `Add a note about ${contact.firstname}`));
      const commentField = field("Comment", "comment", { multiline: true, maxLength: 5000, full: true });
      noteForm.append(commentField);
      const submit = element("button", "button", "Add Note");
      submit.type = "submit";
      noteForm.append(element("div", "form-actions", "").appendChild(submit).parentElement);

      card.append(details, notesTitle, notesList, noteForm);
      page.append(heading, card);
      main.replaceChildren(page);
      showFlash(page);

      noteForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        clearFieldErrors(noteForm);
        if (!noteForm.reportValidity()) return;
        submit.disabled = true;
        try {
          await window.crmApi.post("api/note_create.php", {
            contact_id: Number(id),
            comment: new FormData(noteForm).get("comment")
          });
          flashMessage = "Note added successfully.";
          renderContact(id);
        } catch (error) {
          if (error.errors) renderFieldErrors(noteForm, error.errors);
          showMessage(noteForm, error.message);
        } finally {
          submit.disabled = false;
        }
      });
    } catch (error) {
      main.replaceChildren();
      showMessage(main, error.message);
    }
  }

  async function updateContact(id, action) {
    try {
      await window.crmApi.post("api/contact_update.php", { action, contact_id: Number(id) });
      flashMessage = action === "assign_me" ? "Contact assigned to you." : "Contact type updated.";
      renderContact(id);
    } catch (error) {
      showMessage(main, error.message);
    }
  }

  async function renderUsers() {
    setActiveNav("users");
    setLoading("Loading users…");
    try {
      const users = await window.crmApi.get("api/users.php");
      const page = element("section");
      const card = element("div", "card table-wrap");
      const heading = makeHeading("Users", link("＋ Add User", "#/users/new", "button"));
      if (users.length === 0) {
        card.append(element("div", "empty-state", "No users found."));
      } else {
        const table = element("table");
        const head = element("thead");
        const headerRow = element("tr");
        ["Name", "Email", "Role", "Created"].forEach((name) => headerRow.append(element("th", "", name)));
        head.append(headerRow);
        const body = element("tbody");
        users.forEach((user) => {
          const row = element("tr");
          row.append(
            element("td", "", `${user.firstname} ${user.lastname}`),
            element("td", "", user.email),
            element("td", "", user.role),
            element("td", "", formatDate(user.created_at))
          );
          body.append(row);
        });
        table.append(head, body);
        card.append(table);
      }
      page.append(heading, card);
      main.replaceChildren(page);
    } catch (error) {
      main.replaceChildren();
      showMessage(main, error.message);
    }
  }

  function renderNewUser() {
    setActiveNav("users/new");
    const page = element("section");
    const heading = makeHeading("Add User");
    const form = element("form", "card form-card");
    const grid = element("div", "form-grid");
    grid.append(
      field("First Name", "firstname", { maxLength: 50, autocomplete: "given-name" }),
      field("Last Name", "lastname", { maxLength: 50, autocomplete: "family-name" }),
      field("Email", "email", { type: "email", maxLength: 255, autocomplete: "email" }),
      field("Password", "password", {
        type: "password",
        autocomplete: "new-password",
        minLength: 8,
        pattern: "(?=.*[A-Za-z])(?=.*[0-9])(?=.*[A-Z]).{8,}",
        patternTitle: "Use at least 8 characters, including a letter, a number, and an uppercase letter.",
        full: true
      }),
      field("Role", "role", { choices: ["Member", "Admin"].map((item) => ({ value: item, label: item })) })
    );
    const actions = element("div", "form-actions");
    const submit = element("button", "button", "Save User");
    submit.type = "submit";
    actions.append(submit, link("Cancel", "#/users", "button button-secondary"));
    form.append(grid, actions, element("p", "form-hint", "Password must be at least 8 characters with a letter, a number, and an uppercase letter."));
    page.append(heading, form);
    main.replaceChildren(page);
    showFlash(page);

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearFieldErrors(form);
      if (!form.reportValidity()) return;
      submit.disabled = true;
      try {
        await window.crmApi.post("api/user_create.php", Object.fromEntries(new FormData(form)));
        form.reset();
        showMessage(page, "User created successfully.", "success");
      } catch (error) {
        if (error.errors) renderFieldErrors(form, error.errors);
        showMessage(page, error.message);
      } finally {
        submit.disabled = false;
      }
    });
  }

  async function renderRoute() {
    const route = getRoute();
    if (!currentUser) {
      if (route !== "login") {
        window.location.hash = "#/login";
        return;
      }
      renderLogin();
      return;
    }
    updateShell();
    if (route === "login") {
      window.location.hash = "#/dashboard";
      return;
    }
    if (route === "dashboard") return renderDashboard();
    if (route === "contacts/new") return renderNewContact();
    const contactMatch = route.match(/^contacts\/(\d+)$/);
    if (contactMatch) return renderContact(contactMatch[1]);
    if (route === "users") {
      if (currentUser.role !== "Admin") {
        window.location.hash = "#/dashboard";
        return;
      }
      return renderUsers();
    }
    if (route === "users/new") {
      if (currentUser.role !== "Admin") {
        window.location.hash = "#/dashboard";
        return;
      }
      return renderNewUser();
    }
    window.location.hash = "#/dashboard";
  }

  document.getElementById("logout-button").addEventListener("click", async () => {
    const logoutButton = document.getElementById("logout-button");
    logoutButton.disabled = true;
    try {
      await window.crmApi.get("api/logout.php");
      currentUser = null;
      updateShell();
      window.location.hash = "#/login";
      renderLogin();
    } catch (error) {
      showMessage(main, error.message);
    } finally {
      logoutButton.disabled = false;
    }
  });

  window.addEventListener("hashchange", renderRoute);
  window.addEventListener("DOMContentLoaded", async () => {
    try {
      const session = await window.crmApi.get("api/session.php");
      currentUser = session.logged_in ? session.user : null;
      updateShell();
      if (!currentUser && getRoute() !== "login") window.location.hash = "#/login";
      else if (currentUser && getRoute() === "login") window.location.hash = "#/dashboard";
      else renderRoute();
    } catch (error) {
      currentUser = null;
      updateShell();
      renderLogin(error.message);
    }
  }, { once: true });
})();
