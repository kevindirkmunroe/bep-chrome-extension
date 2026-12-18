console.log("[content.js] Content script loaded:", window.location.href);
chrome.runtime.sendMessage({
  type: "FORM_LOADED",
  url: window.location.href
});

// Check immediately when the page loads if we just came from a submit.
// If from submit, grab the URL and broadcast it.
if (sessionStorage.getItem("ext_awaiting_redirect") === "true") {
  sessionStorage.removeItem("ext_awaiting_redirect"); // Clear the flag

  const finalUrl = window.location.href;
  console.log("[content.js] 2nd loading; Form redirected to:", finalUrl);

  // Send the recorded URL to your background script or backend
  chrome.runtime.sendMessage({ type: "RECORD_URL", url: finalUrl });
}

function formatDateForFuncheap(datetime) {
  const d = new Date(datetime);

  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const yyyy = d.getFullYear();

  return `${mm}/${dd}/${yyyy}`;
}

function detectPlatform(){
  if (window.location.hostname.includes("funcheap")) {
    return "funcheapsf";
  }else if(window.location.hostname.includes("visitoakland")){
    return "visitoakland";
  }else if(window.location.hostname.includes("indybay")){
    return "indybay";
  }else if(window.location.hostname.includes("sfstation")){
    return "sfstation";
  }else if(window.location.hostname.includes("dothebay")){
    return "dothebay";
  }else if(window.location.hostname.includes("patch")){
    return "patch";
  }else if(window.location.hostname.includes("sfweekly")
      || window.location.hostname.includes("sfexaminer")
      || window.location.hostname.includes("evvnt")){
    return "sfweekly";
  }else if(window.location.hostname.includes("diablomag")
      || window.location.hostname.includes("evvnt")){
    return "diablomagazine";
  }else if(window.location.hostname.includes("cityspark")){
    if(window.location.pathname.includes("EastBayTimes")){
      return "eastbaytimes";
    }else if(window.location.pathname.includes("EastBayMagazine")){
      return "eastbaymagazine";
    }else if(window.location.pathname.includes("MetroSiliconValley")) {
      return "metrosiliconvalley";
    }
  }
}

const parseTime = (isoString) => {
  if (!isoString) return { hour: "", minute: "", ampm: "AM" };

  const date = new Date(isoString);
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const year = date.getFullYear();

  let hours = date.getHours(); // 0–23
  const minutes = date.getMinutes();
  const ampm = hours >= 12 ? "PM" : "AM";

  // convert to 12-hour format
  hours = hours % 12;
  if (hours === 0) hours = 12;

  return {
    month: String(month),
    day: String(day),
    year: String(year),
    hour: String(hours),                 // "8"
    minute: String(minutes).padStart(2, "0"), // "30"
    ampm                                 // "PM"
  };
};

// Helper for rich text editors like ProseMirror
// and other React-based editors
function setRichTextValue(el, value) {
  if (!el || el.getAttribute("contenteditable") !== "true") {
    throw new Error("Editable element not found");
  }

  el.focus();

  const selection = window.getSelection();
  const range = document.createRange();

  range.selectNodeContents(el);
  selection.removeAllRanges();
  selection.addRange(range);

  const inserted = document.execCommand(
      "insertText",
      false,
      String(value)
  );

  if (!inserted) {
    throw new Error("Rich-text insertion failed");
  }

  el.dispatchEvent(new Event("input", {
    bubbles: true
  }));
}

// Helper for Region dropdown
function selectDropdownByText(selectEl, targetText) {
  const options = Array.from(selectEl.options);

  const match = options.find(
      (opt) => opt.text.trim().toLowerCase() === targetText.toLowerCase()
  );

  if (!match) {
    console.warn("❌ No matching option for:", targetText);
    return;
  }

  selectEl.value = match.value;

  // 🔥 trigger change for frameworks (Gravity Forms etc)
  selectEl.dispatchEvent(new Event("change", { bubbles: true }));
  selectEl.style.border = "5px solid #F89D86";
  selectEl.style.borderRadius = "5px";

  // console.log(`✅ Selected ${match.text} (${match.value})`);
}

// Helper for setting value in form in case straightup element.value = "XYZ" doesn't work
const setSelectValue = (el, value) => {
  el.value = value;

  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
};

//
// Helper for sfstation select pulldown. It is not a
// <select> tag, it is an Angular UI Bootstrap typeahead.
//
// For these, the reliable automation pattern is usually:
//
// focus input
// set input value
// dispatch input/change/keydown
// wait for dropdown items
// click matching <a title="...">
//
async function selectSfStationCategory(categoryName) {
  const input = document.querySelector('input[name="category_0"]');

  if (!input) {
    console.warn("[SFStation] category input not found");
    return false;
  }

  input.focus();

  // Clear existing value
  input.value = "";
  input.dispatchEvent(new Event("input", { bubbles: true }));

  // Type category text
  input.value = categoryName;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
  input.dispatchEvent(new KeyboardEvent("keydown", {
    bubbles: true,
    key: categoryName[0] || "A"
  }));

  // Wait for Angular typeahead results
  const option = await waitForElement(() => {
    const links = Array.from(
        document.querySelectorAll('ul[uib-typeahead-popup] li a')
    );

    return links.find(
        a => a.getAttribute("title")?.trim() === categoryName
    );
  }, 3000);

  if (!option) {
    console.warn("[SFStation] category option not found:", categoryName);
    return false;
  }

  option.click();

  input.dispatchEvent(new Event("change", { bubbles: true }));
  input.style.border = "5px solid #F89D86";
  input.style.borderRadius = "5px";
  input.blur();

  // console.log("[SFStation] selected category:", categoryName);
  return true;
}

function waitForElement(getter, timeoutMs = 3000, intervalMs = 100) {
  return new Promise((resolve) => {
    const started = Date.now();

    const timer = setInterval(() => {
      const el = getter();

      if (el) {
        clearInterval(timer);
        resolve(el);
        return;
      }

      if (Date.now() - started > timeoutMs) {
        clearInterval(timer);
        resolve(null);
      }
    }, intervalMs);
  });
}

//
// Helper for Multi-select listbox (e.g. visitoakland categories
//
function selectMultiSelectOptionByText(selector, targetText) {
  try {
    const select = document.querySelector(selector);

    if (!select) {
      console.warn("Select not found:", selector);
      return;
    }

    const options = Array.from(select.options);

    const match = options.find(
        opt => opt.textContent.trim() === targetText
    );

    if (!match) {
      console.warn("No option found:", targetText);
      return;
    }

    match.selected = true;

    select.dispatchEvent(new Event("input", {bubbles: true}));
    select.dispatchEvent(new Event("change", {bubbles: true}));

    // console.log("Selected:", targetText, match.value);
  }catch(err){
    console.error(`Error on selectMultiSelectOptionByText: ${err}`);
  }
}

//
// Helpers for radio buttons and checkboxes
//
function clickAndHighlight(selector){
  const el = document.querySelector(selector);
  el.click();
  el.style.border = "5px solid #F89D86";
  el.style.borderRadius = "5px";
  // console.log("Clicked:", selector);
}

//
// Helper for textarea
//
function setTextarea(selector, value) {
  const textarea = document.querySelector(selector);

  if (!textarea) {
    // console.log("textarea not found");
    return;
  }
  textarea.focus();
  textarea.value = value;
  textarea.dispatchEvent(
      new Event("input", { bubbles: true })
  );
  textarea.dispatchEvent(
      new Event("change", { bubbles: true })
  );
  textarea.style.border = "5px solid #F89D86";
  textarea.style.borderRadius = "5px";
  textarea.blur();
}
//
// Helper for adding images in platform pages
//
const base64ToFile = async (base64, filename, mimeType) => {
  const res = await fetch(base64);
  const blob = await res.blob();
  return new File([blob], filename, { type: mimeType });
};

//
// Helpers for Chosen.js
//
function setChosenDropdown(container, desiredValue) {
  if (!container) {
    console.warn("Chosen container not found");
    return false;
  }

  const trigger = Array.from(container.children).find(
      child =>
          child instanceof HTMLElement &&
          child.classList.contains("chzn-single")
  );

  if (!trigger) {
    console.warn(
        "Chosen trigger not found. Children:",
        Array.from(container.children).map(child => ({
          tag: child.tagName,
          className: child.className
        }))
    );

    return false;
  }

  trigger.dispatchEvent(
      new MouseEvent("mousedown", {
        bubbles: true,
        cancelable: true,
        view: window
      })
  );

  trigger.dispatchEvent(
      new MouseEvent("mouseup", {
        bubbles: true,
        cancelable: true,
        view: window
      })
  );

  trigger.click();

  const options = Array.from(
      container.querySelectorAll(
          ".chzn-results li.active-result"
      )
  );

  const matchingOption = options.find(
      option =>
          option.textContent.trim() === desiredValue.trim()
  );

  // console.log("Desired Chosen value:", desiredValue);
  // console.log(
  //     "Matching option:",
  //     matchingOption
  //         ? matchingOption.textContent.trim()
  //         : null
  // );

  if (!matchingOption) {
    console.warn(
        "Chosen option not found:",
        desiredValue,
        "Available options:",
        options.map(option => option.textContent.trim())
    );

    return false;
  }

  matchingOption.dispatchEvent(
      new MouseEvent("mousedown", {
        bubbles: true,
        cancelable: true,
        view: window
      })
  );

  matchingOption.dispatchEvent(
      new MouseEvent("mouseup", {
        bubbles: true,
        cancelable: true,
        view: window
      })
  );

  matchingOption.click();

  return true;
}

function setChosenElement(container, desiredValue) {
  if (!container) {
    return false;
  }

  const trigger = container.querySelector(".chzn-single");
  const matchingOption = Array.from(
      container.querySelectorAll(".chzn-results li")
  ).find(
      option => option.textContent?.trim() === desiredValue
  );

  if (!trigger || !matchingOption) {
    return false;
  }

  trigger.dispatchEvent(
      new MouseEvent("mousedown", { bubbles: true })
  );

  matchingOption.dispatchEvent(
      new MouseEvent("mouseup", { bubbles: true })
  );

  matchingOption.click();

  return true;
}

function setChosenCategory(
    container,
    desiredValue,
) {
  if (!container) {
    console.warn("Category Chosen container not found");
    return false;
  }

  const trigger = container.querySelector<HTMLElement>(".chzn-single");

  if (!trigger) {
    console.warn("Category trigger not found");
    return false;
  }

  // Open the Chosen dropdown
  trigger.dispatchEvent(
      new MouseEvent("mousedown", {
        bubbles: true,
        cancelable: true,
        view: window
      })
  );

  trigger.dispatchEvent(
      new MouseEvent("mouseup", {
        bubbles: true,
        cancelable: true,
        view: window
      })
  );

  trigger.click();

  const options = Array.from(
      container.querySelectorAll<HTMLElement>(
          ".chzn-results li.active-result"
      )
  );

  const matchingOption = options.find(
      option => option.textContent?.trim() === desiredValue.trim()
  );

  // console.log(
  //     "Matching category option:",
  //     matchingOption?.textContent?.trim()
  // );

  if (!matchingOption) {
    console.warn(`Category option not found: ${desiredValue}`);
    return false;
  }

  // Chosen normally selects on mouseup, not click
  matchingOption.dispatchEvent(
      new MouseEvent("mousedown", {
        bubbles: true,
        cancelable: true,
        view: window
      })
  );

  matchingOption.dispatchEvent(
      new MouseEvent("mouseup", {
        bubbles: true,
        cancelable: true,
        view: window
      })
  );

  matchingOption.click();

  return true;
}

function formatDoTheBayHour(dateTime) {
  const date = new Date(dateTime);
  let hour = date.getHours();
  const period = hour >= 12 ? "PM" : "AM";

  hour %= 12;
  hour = hour || 12;

  return hour === 12
      ? `12 ${period}`
      : `${String(hour).padStart(2, "0")} ${period}`;
}

//
// Helpers for Wordpress text areas: MCE
//
function setTinyMCE(selector, value) {
  const iframe = document.querySelector(selector);

  if (!iframe) {
    // console.log("TinyMCE iframe not found");
    return;
  }
  const doc = iframe.contentDocument || iframe.contentWindow.document;
  if (!doc) {
    // console.log("No iframe document");
    return;
  }
  const body = doc.querySelector("#tinymce");

  if (!body) {
    // console.log("TinyMCE body not found");
    return;
  }
  body.innerHTML = `<p>${value}</p>`;
  // console.log("TinyMCE content set");
}

function waitAndSetTinyMCE(selector, value) {
  const interval = setInterval(() => {
    const iframe = document.querySelector(selector);

    if (iframe && iframe.contentDocument) {
      clearInterval(interval);
      setTinyMCE(selector, value);
    }
  }, 500);
}

// FunCheap is using Gravity Forms (WordPress)
// → forms load after page load
// Use waitAndSet to wait for element to load
function waitAndSet(selector, value, root = document) {
  const interval = setInterval(() => {
    const el = root.querySelector(selector);

    if (el) {
      clearInterval(interval);

      el.value = value;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));

      el.style.border = "5px solid #F89D86";
      el.style.borderRadius = "5px";
      // console.log("Filled:", selector);
    }else{
      console.log("Selector not found: ", selector);
    }
  }, 1000);
}

function splitLocalDateTime(dt) {
  const normalized = dt.replace(" ", "T");
  const [datePart, timePartRaw] = normalized.split("T");
  const [year, month, day] = datePart.split("-");
  const [hour, minute] = timePartRaw.slice(0, 5).split(":");

  return {
    year,
    month,
    day,
    hour,
    minute
  };
}

function setupSender() {

  window.addEventListener("message", (event) => {
    if (event.data?.type === "LOCALBUZZ_PING") {
      window.postMessage(
          {
            type: "LOCALBUZZ_PONG",
            version: chrome.runtime.getManifest().version
          },
          "*"
      );
    }
  });

  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    if (event.origin !== window.location.origin) return;
    if (event.data?.type !== "AIRHORN_INSPECT_FORM") return;

    console.log(`[content.js] sending msg AGENT_START_INSPECTION`);
    // chrome.runtime.sendMessage({
    //   type: "AGENT_START_INSPECTION",
    //   platform: event.data.platform
    // });

    chrome.runtime.sendMessage(
        {
          type: "AGENT_START_INSPECTION",
          platform: event.data.platform
        },
        (response) => {
          if (chrome.runtime.lastError) {
            console.error(
                "[content.js] Message error:",
                chrome.runtime.lastError.message
            );
            return;
          }

          console.log("[content.js] Background response:", response);
        }
    );
  });

  window.addEventListener("message", (event) => {
    if (!chrome?.runtime?.id) {
      console.warn("[LocalBuzz] extension context invalidated");
      return;
    }

    if (event.source !== window) return;
    const eventDataType = event.data?.type;
    // console.log(`event.data.type ${eventDataType}`);
    if (!eventDataType?.startsWith("AIRHORN_AUTOFILL")) return;

    const job = {
      payload: event.data.payload,
      platform: event.data.platform,
      createdAt: Date.now()
    };

    console.log("[bridge] received from Airhorn React", job);

    try {

      // console.log("[bridge] about to store job...");
      chrome.storage.local.set(
          { [eventDataType]: job },
          () => {
            if (chrome.runtime.lastError) {
              console.error("[bridge] storage error:", chrome.runtime.lastError);
              return;
            }

            // console.log("[bridge] saved job");

            chrome.storage.local.get(key, (result) => {
              // console.log("[bridge] read back:", result);
            });
          }
      );
      // console.log("[bridge] done.");
    } catch (err) {
      console.error("[bridge] exception during storage set:", err);
    }
  });
}

//
// Helper that pulls key/values from a map and sets fields
// key=form element id, value=form content
//
function autofillFromMap(event, map, root = document) {
  Object.entries(map).forEach(([key, selector]) => {
    const value = event[key];

    if (!value) return;

    waitAndSet(selector, value, root);
  });
}

function autofillFuncheap(event) {
  // console.log("Autofilling FuncheapSF", event);

  autofillFromMap(event, SELECTOR_MAPPINGS.funcheapsf);
  waitAndSetTinyMCE("#input_18_2_ifr", event.description);
  waitAndSet("#input_18_43_2", event.email);

  // translate canonical category to fc category...
  // console.log(`event.category=${event.category}`);
  const fcCategory = CATEGORY_MAPPINGS.funcheapsf[event.category];
  // console.log(`event.category=${event.category}, fcCategory=${fcCategory}`);
  // then get selector for fc category...
  const fcCategorySelector = SELECTOR_MAPPINGS.funcheapsfCategories[fcCategory];
  // console.log(`event.category=${event.category}, fcCategory=${fcCategory}, fcCategorySelector=${fcCategorySelector}`);
  if (fcCategorySelector) {
    clickAndHighlight(fcCategorySelector); // Online or In-Person: In Person
  }

  if(event.start_datetime){
    // start date...
    const formattedDate = formatDateForFuncheap(event.start_datetime);
    waitAndSet("#input_18_12", formattedDate);
    // start time...
    const  {hour, minute, ampm} =  parseTime(event.start_datetime);
    waitAndSet("#input_18_5_1", Number(hour));
    waitAndSet("#input_18_5_2", Number(minute));
    waitAndSet("#input_18_5_3", ampm?.toLowerCase());

    // checkboxes and radio buttons. Pick most common options...
    clickAndHighlight('#label_18_128_0'); // Frequency: Single Day Event
    clickAndHighlight('#label_18_106_1'); // Online or In-Person: In Person
    if(event.price){
      clickAndHighlight('#label_18_107_1'); // Free or Paid: Paid
      waitAndSet("#input_18_111", event.price);
    }else {
      clickAndHighlight('#label_18_107_0'); // Free or Paid: Free
    }

    const select = document.querySelector("#input_18_133");
    if (select && event.region) {
      selectDropdownByText(select, event.region);
    }
  }
}

function autofillVisitOakland(event) {
  // console.log("Autofilling VisitOakland", event);

  autofillFromMap(event, SELECTOR_MAPPINGS.visitoakland);
  const { event_hour_12, event_minute, event_ampm} = event.date_fields;
  waitAndSet("#starttime", `${event_hour_12}:${event_minute} ${event_ampm}`);
  waitAndSet("#email", event.email);
  waitAndSet("#phone", event.phone);
  // console.log(`setting #city to ${event.city}`);
  waitAndSet("#city", event.city);
  setSelectValue(document.querySelector("#state"), "CA");

  const voCategory = CATEGORY_MAPPINGS.visitoakland[event.category];
  selectMultiSelectOptionByText("#categories", voCategory);

  selectDropdownByText(document.querySelector("#udf_91"), event.region);
}

const indyBayDate = (hour, ampm) => {
  if(hour === '12'){
    if(ampm ==='am'){
      return 'Midnight';
    }else{
      return 'Noon';
    }
  }
  if(hour > 12){
    return `${24 - hour} ${ampm.toUpperCase()}`;
  }
  return `${hour} ${ampm.toUpperCase()}`;
}

function autofillIndyBay(event) {
  // console.log("Autofilling IndyBay", event);

  autofillFromMap(event, SELECTOR_MAPPINGS.indybay);

  selectDropdownByText(document.querySelector("#topic_id"), "Arts + Action");
  selectDropdownByText(document.querySelector("#event_type_id"), "Other");
  // Date has 4 fields
  const { year, month, day } =
      splitLocalDateTime(event.start_datetime);
  const { event_hour_12, event_ampm } = event.date_fields;
  const trimmedMonth = month.startsWith('0') ? month.substring(1) : month;
  selectDropdownByText(document.querySelector("#displayed_date_month"), trimmedMonth);
  selectDropdownByText(document.querySelector("#displayed_date_day"), day);
  selectDropdownByText(document.querySelector("#displayed_date_year"), year);
  selectDropdownByText(document.querySelector("#displayed_date_hour"), indyBayDate(event_hour_12, event_ampm));
  selectDropdownByText(document.querySelector("#region_id"), event.region);

  // SWAG number, user can change...
  selectDropdownByText(document.querySelector("#event_duration"), "3:00");
}

function autofillSFStation(event) {
  // console.log("Autofilling SFStation", event);
  autofillFromMap(event, SELECTOR_MAPPINGS.sfstation);
  // category
  const sfsCategory = CATEGORY_MAPPINGS.sfstation[event.category.trim()];
  // console.log(`sfstation: category: ${event.category} mapping ${sfsCategory}`);
  selectSfStationCategory(sfsCategory);
}

function clickButtonByText(text, root = document) {
  console.info(`[Airhorn] Searching for Button: ${text}`);

  const button = [...root.querySelectorAll("button")]
      .find(el => el.textContent.trim() === text);

  if (!button || button.disabled) {
    console.warn(`[Airhorn] Button unavailable: ${text}`);
    return false;
  }

  console.info(`[Airhorn] Clicking Button: ${text}`);

  button.click();
  return true;
}

function autofillSFWeekly(event) {
  console.log("[Airhorn] Autofilling SF Weekly", event);
  const root = document
      .querySelector('[id^="evvnt-calendar-"]')
      ?.shadowRoot;
  clickButtonByText("Create an Event", root);
  const { year, month, day } =
      splitLocalDateTime(event.start_datetime);
  const date = new Date(event.start_datetime);
  const shortMonth = date.toLocaleString('en-US', { month: 'short' });
  const time = date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });

  const twoHoursLater = new Date(date.getTime() + (2 * 60 * 60 * 1000));
  const timeEnd = twoHoursLater.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });

  event.start_datetime=`${day} ${shortMonth} ${year}`
  event.start_time=time;
  event.end_time=timeEnd;
  autofillFromMap(event, SELECTOR_MAPPINGS.sfweekly, root);
}

function autofillDoTheBay(event) {
  // console.log("Autofilling DoTheBay", event);
  autofillFromMap(event, SELECTOR_MAPPINGS.dothebay);

  // calendar date
  const { year, month, day, hour, ampm }
      = parseTime(event.start_datetime);
  console.log(`Autofilling DoTheBay, from ${event.start_datetime} => date: ${year}-${month}-${day}`);

  waitAndSet("#event_begin_date", `${year}-${month}-${day}`);

  // start time
  const beginTimeContainer = document.querySelector(
      '[id^="event_begin_time_"][id$="_chzn"]'
  );

  setChosenElement(beginTimeContainer, formatDoTheBayHour(event.start_datetime));
  beginTimeContainer.style.border = "5px solid #F89D86";
  beginTimeContainer.style.borderRadius = "5px";

  // category
  const dtbCategory = CATEGORY_MAPPINGS.dothebay[event.category.trim()];
  // console.log(`Category key: ${event.category} value: ${dtbCategory}`);
  const categoryContainer = document.querySelector(
      '[id^="event_category_id_"][id$="_chzn"]'
  );
  setChosenDropdown(categoryContainer, dtbCategory);
  categoryContainer.style.border = "5px solid #F89D86";
  categoryContainer.style.borderRadius = "5px";
}

function cityspark_setInputValue(el, value) {
  el.focus();

  // ProseMirror rich-text editor
  if (el.matches('.ProseMirror[contenteditable="true"]')) {
    const selection = window.getSelection();
    const range = document.createRange();

    range.selectNodeContents(el);
    selection.removeAllRanges();
    selection.addRange(range);

    const inserted = document.execCommand(
        "insertText",
        false,
        String(value)
    );

    if (!inserted) {
      throw new Error("ProseMirror text insertion failed");
    }

    return;
  }

  // Standard HTML input
  const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value"
  )?.set;

  if (!setter) {
    throw new Error("Native input setter not found");
  }

  setter.call(el, String(value));

  el.dispatchEvent(new Event("input", {
    bubbles: true
  }));

  el.dispatchEvent(new Event("change", {
    bubbles: true
  }));
}

async function selectCitySparkCategory(dropdown, category) {
  const input = dropdown.querySelector(".multiselect__input");

  if (!input) return false;

  // Open dropdown and enter search text
  input.focus();
  input.value = category;
  input.dispatchEvent(new Event("input", { bubbles: true }));

  // Allow Vue to update the filtered options
  await new Promise(resolve => setTimeout(resolve, 200));

  const options = Array.from(
      dropdown.querySelectorAll(".multiselect__option")
  );

  const match = options.find(option =>
      option.textContent.trim().toLowerCase() ===
      category.trim().toLowerCase()
  );

  if (!match) {
    console.warn("Category not found:", category);
    return false;
  }

  match.click();
  return true;
}

function cityspark_setInputByLabel(labelText, value) {
  const interval = setInterval(() => {

    const group = [...document.querySelectorAll(".form-group")]
        .find(group => {
          const label = group.querySelector(":scope > label");

          return label?.getAttribute("for") === labelText ||
              label?.textContent?.trim() === labelText;
        });

    // Support both standard inputs and ProseMirror
    const el = group?.querySelector(
        'input[type="text"], .ProseMirror[contenteditable="true"]'
    ) ?? null;

    if (el) {
      clearInterval(interval);

      cityspark_setInputValue(el, value);

      group.style.border = "5px solid #F89D86";
      group.style.borderRadius = "5px";
    }
  }, 1000);
}

function shortMonth(month) {
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
  ];

  return months[Number(month) - 1] ?? null;
}

function autofillCitySpark(event){
  console.log("Autofilling CitySpark", event);

  waitAndSet('input[name="EventTitle"]', event.title);
  waitAndSet('input[name="EventUrl"]', event.website);
  waitAndSet('input[aria-controls="54-suggestions"]', event.location_name);

  cityspark_setInputByLabel('Event Format', 'In-Person');
  cityspark_setInputByLabel('Organization', event.organization);
  cityspark_setInputByLabel('Contact Name', event.name);
  cityspark_setInputByLabel('Email Address', event.email);
  cityspark_setInputByLabel('Phone Number', event.phone);
  cityspark_setInputByLabel('Description', event.description);

  const categoryDropdown = Array.from(
      document.querySelectorAll(".multiselect")
  ).find(el =>
      Array.from(el.querySelectorAll(".level0"))
          .some(option =>
              option.textContent.trim() === "Performing Arts"
          )
  );
  selectCitySparkCategory(categoryDropdown, event.category);
  categoryDropdown.style.border = "5px solid #F89D86";
  categoryDropdown.style.borderRadius = "5px";

  let selector = 'input[name="IsTicketed"][value="2"]';
  let radio = document.querySelector(selector);
  radio?.click();

  const getPrices = (test) => {
    const prices = test.split('-');
    const low = prices[0].trim();
    const high = prices.length > 1 ? prices[1].trim() : prices[0].trim();

    return {low: low.startsWith('$') ? low.substring(1) : low,
      high: high.startsWith('$') ? high.substring(1) : high}
  }

  if(event.price && event.price !== "" && event.price !== "$0" && event.price !== "$0.00" && event.price !== "0" && event.price !== "0.00"){
    cityspark_setInputByLabel('Pricing Notes', event.price);
    selector = 'input[name="Free Or Paid"][value="1"]';
    radio = document.querySelector(selector);
    radio?.click();

    // handle low price - high price designation
    const prices = getPrices(event.price);
    waitAndSet('input[name="lowPrice"]', prices.low);
    waitAndSet('input[name="highPrice"]', prices.high);
  }else{
    selector = 'input[name="Free Or Paid"][value="2"]';
    radio = document.querySelector(selector);
    radio?.click();
  }

  waitAndSet('input[name="Ticket Url"]', event.website);
  waitAndSet('input[name="address1"]', event.address_fields.street);
  waitAndSet('input[aria-controls="59-suggestions"]', event.address_fields.city);
  waitAndSet('input[name="StateCode"]', event.address_fields.state);
  waitAndSet('input[name="Zip"]', event.address_fields.zip);

  // Handle start date...
  const dateInput = document.querySelector(
      'input.mx-input[name="date"]:not([placeholder="start"]):not([placeholder="end"])'
  );

  const startInput = document.querySelector(
      'input.mx-input[placeholder="start"]'
  );

  const endInput = document.querySelector(
      'input.mx-input[placeholder="end"]'
  );
  const df = event.date_fields;
  cityspark_setInputValue(dateInput, `${shortMonth(df.event_month)} ${df.event_day} ${df.event_year}`);
  cityspark_setInputValue(startInput, `${df.event_hour_12}:${df.event_minute} ${df.event_ampm}`);

  dateInput.style.border = "5px solid #F89D86";
  dateInput.style.borderRadius = "5px";
  startInput.style.border = "5px solid #F89D86";
  startInput.style.borderRadius = "5px";
}

function patch_setReactInputValue(el, value) {
  const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value"
  )?.set;

  setter.call(el, String(value));

  el.dispatchEvent(new Event("input", {
    bubbles: true
  }));
}

function patch_setTimePicker(timePicker, ampmGroup, time) {
  // Accepts "9:00 AM", "12:30 PM", etc.
  const match = String(time).trim().match(
      /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i
  );

  if (!match) {
    throw new Error(`Invalid time format: ${time}`);
  }

  const [, hour, minute, period] = match;

  if (+hour < 1 || +hour > 12 || +minute > 59) {
    throw new Error(`Invalid time: ${time}`);
  }

  const hourInput = timePicker.querySelector(
      'input[type="number"][min="1"][max="12"]'
  );

  const minuteInput = timePicker.querySelector(
      'input[type="number"][min="0"][max="59"]'
  );

  if (!hourInput || !minuteInput) {
    throw new Error("Time inputs not found");
  }

  function setNumberInput(el, value) {
    const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
    ).set;

    el.focus();
    setter.call(el, value);

    el.dispatchEvent(new Event("input", {
      bubbles: true
    }));

    el.dispatchEvent(new Event("change", {
      bubbles: true
    }));

    el.blur();
  }

  setNumberInput(hourInput, hour);
  setNumberInput(minuteInput, minute);

  // Click the AM/PM toggle to update React state
  const button = [...ampmGroup.querySelectorAll("button")]
      .find(btn => btn.textContent.trim().toUpperCase() === period.toUpperCase());

  if (!button) {
    throw new Error(`${period} button not found`);
  }

  if (!button.className.includes("toggle--active")) {
    button.click();
  }
}

function autofillPatch(event){
  console.log(`Running autofill Patch...`);

  const zipElement = document.querySelector(
      'input[role="combobox"][aria-label="Find a community on Patch by entering a town name or ZIP code"]'
  );
  patch_setReactInputValue(zipElement, event.zip);
  waitAndSet('input[name="eventAddress"]', event.address);
  waitAndSet('input[name="eventTitle"]', event.title);

  const df = event.date_fields;
  waitAndSet('input[aria-label="Event Date', `${shortMonth(df.event_month)} ${df.event_day} ${df.event_year}`);
  const editor = document.querySelector(
      '[contenteditable="true"].rx-editor[placeholder="Event description"]'
  );
  const timePicker = document.querySelector(
      '[class*="__timePicker"]'
  );
  const ampmGroup = document.querySelector(
      '[class*="__DateTimeField__btn-group"]'
  );
  patch_setTimePicker(timePicker, ampmGroup, `${df.event_hour_12}:${df.event_minute} ${df.event_ampm}`);

  setRichTextValue(editor, event.description);
}

function runAutofill() {
  console.log(`Running autofill...`);
  const platform = detectPlatform();
  const key = `AIRHORN_AUTOFILL_${platform}`;

  chrome.storage.local.get(key, (data) => {
    const event = data[key]?.payload;
    if (!event) return;

    switch (platform) {
      case "funcheapsf":
        autofillFuncheap(event);
        break;

      case "visitoakland":
        autofillVisitOakland(event);
        break;

      case "indybay":
        autofillIndyBay(event);
        break;

      case "sfstation":
        autofillSFStation(event);
        break;

      case "dothebay":
        autofillDoTheBay(event);
        break;

      case "eastbaymagazine":
      case "eastbaytimes":
      case "metrosiliconvalley":
        autofillCitySpark(event);
        break;

      case "patch":
        autofillPatch(event);
        break;

      case "sfweekly":
      case "diablomagazine":
        autofillSFWeekly(event);
        break;

      default:
        console.warn(`Unsupported platform: ${platform}`);
        break;
    }
  });
}

// Decide whether this content script is running on the Airhorn app
// or on a supported partner submission site.
const hostname = window.location.hostname;
if (hostname.includes("localhost") || hostname === "bep-ui.onrender.com" || hostname === "app.airhorn.com"){
  setupSender();
} else {
  runAutofill();
}


//
// Listen for 'submit' button on Platform's form so we can mark
// Event.platform as submitted.
//
document.addEventListener("submit", (event) => {
  console.log("Form submitted:", event.target);

  // Set flag to mark that submit occurred, so next on-page-load can catch the submit->nextPage
  sessionStorage.setItem("ext_awaiting_redirect", "true");

  chrome.runtime.sendMessage({
    type: "FORM_SUBMITTED",
    url: window.location.href
  });
}, true);

//
// Runs in the Airhorn tab
//
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === "PLATFORM_FORM_SUBMITTED") {

    window.dispatchEvent(
        new CustomEvent("AIRHORN_PLATFORM_SUBMITTED", {
          detail: {
            platformUrl: message.platformUrl
          }
        })
    );
  }
});

//
// Inspect a form and return all its editable fields.
//
function inspectForm() {
  console.log(`[content.js] at inspectForm()...`);

  const fields = [
    ...document.querySelectorAll(
        "input, textarea, select"
    )
  ];

  return fields
      .filter(el =>
          el.type !== "hidden" &&
          el.type !== "submit" &&
          el.type !== "button"
      )
      .map((el, index) => ({
        index,
        tag: el.tagName.toLowerCase(),
        type: el.type || null,
        id: el.id || null,
        name: el.name || null,
        label:
            el.labels?.[0]?.innerText ||
            el.getAttribute("aria-label") ||
            el.placeholder ||
            null,
        value: el.value || "",
        options:
            el.tagName === "SELECT"
                ? [...el.options].map(o => ({
                  value: o.value,
                  text: o.text
                }))
                : undefined
      }));
}

//
// Listen for INSPECT request.
// Return form field data.
//
chrome.runtime.onMessage.addListener(
    (message, sender, sendResponse) => {
      if (message.type === "AGENT_INSPECT_FORM") {
        console.log(`[content.js] got AGENT_INSPECT_FORM`);
        sendResponse({
          success: true,
          url: location.href,
          fields: inspectForm()
        });
      }
    }
);

window.addEventListener("message", (event) => {
  if (event.source !== window) return;
  if (event.origin !== window.location.origin) return;

  const message = event.data;

  if (
      message?.source !== "AIRHORN_UI" ||
      message?.type !== "OPEN_SUBMISSION_WINDOWS"
  ) {
    return;
  }

  console.log("[Airhorn Content] Forwarding window request", message);

  chrome.runtime.sendMessage(
      {
        type: "OPEN_SUBMISSION_WINDOWS",
        platformUrl: message.platformUrl,
        referenceUrl: message.referenceUrl
      },
      (response) => {
        if (chrome.runtime.lastError) {
          console.error(
              "[Airhorn Content] Extension error:",
              chrome.runtime.lastError.message
          );
          return;
        }

        console.log("[Airhorn Content] Background response:", response);
      }
  );
});


window.addEventListener("message", (event) => {
  if (event.source !== window) return;
  if (event.origin !== window.location.origin) return;

  const message = event.data;

  if (
      message?.source !== "AIRHORN_UI" ||
      message?.type !== "CLOSE_SUBMISSION_WINDOWS"
  ) {
    return;
  }

  console.log("[Airhorn Content] Forwarding close window request", message);

  chrome.runtime.sendMessage(
      {
        type: "CLOSE_SUBMISSION_WINDOWS",
        platformWindowId: message.platformWindowId,
        referenceWindowId: message.referenceWindowId
      },
      (response) => {
        if (chrome.runtime.lastError) {
          console.error(
              "[Airhorn Content] Extension error:",
              chrome.runtime.lastError.message
          );
          return;
        }

        if (response?.success) {
          window.postMessage({
            type: "CLOSE_SUBMISSION_WINDOWS_COMPLETE"
          }, window.location.origin);
        }

        console.log("[Airhorn Content] Background response:", response);
      }
  );
});
