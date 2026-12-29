import { SettingActions } from "@orderbook/core/providers/public/settings/actions";
import { getFromStorage, setToStorage } from "@orderbook/core/helpers";

import * as T from "./types";
import * as C from "./constants";
import { newNotificationId, withPushed } from "./notificationStore";
import {
  getNotifications,
  removeAllNotifications,
  updateNotificationSelection,
  setNotifications,
  setRemoteAnnouncements,
} from "./helpers";

const defaultTheme = "dark";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const isBrowser = (process as any).browser;
const defaultLanguage = isBrowser && navigator.language.substring(0, 2);

// TODO: Revert it back when we have light theme support for wallet connect
const theme = defaultTheme as T.SettingState["theme"];

const language = ((isBrowser && localStorage.getItem(C.DEFAULTLANGUAGENAME)) ??
  defaultLanguage) as T.SettingState["language"];

const currency = ((isBrowser && localStorage.getItem(C.DEFAULTCURRENCYNAME)) ??
  "USD") as T.SettingState["currency"];

const notifications = getNotifications();

export const initialState: T.SettingState = {
  notificationAccount: "",
  marketCarousel: "Popular",
  theme,
  currency,
  language,
  notifications,
  chartRebuild: false,
  marketSelectorActive: false,
  ordersHideOtherPairs: true,
  hasExtension: false,
  connectExtension: false,
  connectTrading: false,
};

// React can replay the same dispatch. Applying a dismissal twice could
// consume a later copy with identical stored values. Remember only that
// action object, never its result or a long-lived list of account IDs.
const appliedRowActions = new WeakSet<SettingActions>();

export const settingReducer = (
  state: T.SettingState,
  action: SettingActions
) => {
  const account = state.notificationAccount;
  switch (action.type) {
    case C.NOTIFICATION_ACCOUNT_CHANGED:
      return action.payload === account ? state : {
        ...state, notificationAccount: action.payload, notifications: getNotifications(action.payload),
      };
    case C.SETTINGS_CHANGE_THEME: {
      isBrowser &&
        window.localStorage.setItem(C.DEFAULTTHEMENAME, action.payload);
      return {
        ...state,
        theme: action.payload,
      };
    }
    case C.SETTINGS_CHANGE_LANGUAGE: {
      isBrowser &&
        window.localStorage.setItem(C.DEFAULTLANGUAGENAME, action.payload);
      return {
        ...state,
        language: action.payload,
      };
    }

    case C.SETTINGS_CHANGE_CURRENCY: {
      isBrowser &&
        window.localStorage.setItem(C.DEFAULTCURRENCYNAME, action.payload);
      return {
        ...state,
        currency: action.payload,
      };
    }
    case C.TOGGLE_CHART_REBUILD: {
      return {
        ...state,
        chartRebuild: !state.chartRebuild,
      };
    }
    case C.TOGGLE_MARKET_SELECTOR: {
      return {
        ...state,
        marketSelectorActive: !state.marketSelectorActive,
        sideBarActive: false,
      };
    }
    case C.TOGGLE_ORDERS_PAIRS_SWITCHER: {
      return {
        ...state,
        ordersHideOtherPairs: action.payload,
      };
    }

    // Announcements arrived from /api/announcements. Hand them to helpers and
    // re-derive: getNotifications() already merges announcements with stored
    // notifications and drops anything dismissed, so there is no separate merge
    // path to keep in sync.
    case C.ANNOUNCEMENTS_LOADED: {
      setRemoteAnnouncements(action.payload);
      return {
        ...state,
        notifications: getNotifications(account),
      };
    }

    case C.NOTIFICATION_PUSH: {
      // The callback can finish after a wallet switch. Keep its result with the
      // account that began the operation and preserve the current wallet's view.
      const owner = action.account ?? account;
      const prevObj = getNotifications(owner);
      const data: T.Notification = {
        // Unique even for two pushes in one millisecond - see notificationStore.ts.
        id: newNotificationId(),
        active: true,
        date: Date.now(),
        category: action.payload.category,
        message: action.payload.message,
        type: action.payload.type,
        description: action.payload.description,
        href: action.payload.href,
      };

      // Keeps the newest 16. This was `shift()` on a newest-first list, which
      // evicted the second-newest - see notificationStore.ts.
      const next = withPushed(prevObj ?? [], data);
      setNotifications(next, owner);
      if (owner !== account) return state;

      return {
        ...state,
        notifications: next,
      };
    }

    case C.NOTIFICATION_DELETE_ALL: {
      if (action.account !== account) return state;
      removeAllNotifications(account);
      const notifications = getNotifications(account);
      return {
        ...state,
        notifications,
      };
    }

    case C.TOOGLE_CONNECT_EXTENSION:
      return {
        ...state,
        connectExtension: action.payload || !state.connectExtension,
      };

    case C.TOOGLE_CONNECT_TRADING:
      return {
        ...state,
        connectTrading: action.payload || !state.connectTrading,
      };

    case C.NOTIFICATION_DELETE_BY_ID:
    case C.NOTIFICATION_MARK_AS_READ: {
      if (action.payload.account !== account) return state;
      if (!appliedRowActions.has(action)) {
        const operation = action.type === C.NOTIFICATION_DELETE_BY_ID ? "dismiss" : "read";
        updateNotificationSelection(action.payload, operation);
        appliedRowActions.add(action);
      }
      // Removing a stored ID may reveal a different, still-published item.
      return { ...state, notifications: getNotifications(account) };
    }

    case C.ALL_NOTIFICATION_MARK_AS_READ: {
      if (action.account !== account) return state;
      const notifications = getNotifications(account).map((e) => ({
        ...e,
        active: false,
      }));
      setNotifications(notifications, account);
      return { ...state, notifications };
    }

    case C.CHECK_HAS_EXTENSION: {
      return {
        ...state,
        hasExtension: true,
      };
    }

    case C.SET_MARKET_CAROUSEL: {
      setToStorage(C.DEFAULTMARKETCAROUSEL, action.payload);
      return { ...state, marketCarousel: action.payload };
    }

    case C.GET_MARKET_CAROUSEL: {
      const value = getFromStorage(C.DEFAULTMARKETCAROUSEL) as T.MarketCarousel;

      if (C.marketCarouselValues.includes(value))
        return { ...state, marketCarousel: value };

      return state;
    }

    default:
      return state;
  }
};
