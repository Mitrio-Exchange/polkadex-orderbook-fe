import { useReducer, useEffect, useCallback, useRef } from "react";
import { endOfDay, startOfMonth } from "date-fns";
import { useSettingsProvider } from "@orderbook/core/providers/public/settings";
import { SHELL } from "@/copy/shell";

import { useProfile } from "../profile";

import * as A from "./actions";
import * as T from "./types";
import { Provider } from "./context";
import { initialState, sessionReducer } from "./reducer";

export const SessionProvider: T.SessionComponent = ({ children }) => {
  const [state, dispatch] = useReducer(sessionReducer, initialState);
  const profileState = useProfile();
  const address = profileState.selectedAddresses.mainAddress;
  const { onHandleError } = useSettingsProvider();

  // Dates the user chose stay as they are. The usual range goes on with the day.
  const chosen = useRef(false);
  const onFetchSession = useCallback(() => {
    chosen.current = false;
    dispatch(A.userSessionFetch());
    try {
      // add default user session values
      const now = new Date();
      const dateFrom = startOfMonth(now);
      const dateTo = endOfDay(now); // adds 2 hours to current time
      dispatch(A.userSessionData({ dateFrom, dateTo }));
    } catch (error) {
      onHandleError(SHELL.loadFailed);
      dispatch(A.userSessionError(error as Error));
    }
  }, [onHandleError]);

  const dispatchUserSessionData = useCallback(
    ({ dateFrom, dateTo }: T.SessionState) => {
      const now = new Date();
      chosen.current = dateFrom.getTime() !== startOfMonth(now).getTime() || dateTo.getTime() !== endOfDay(now).getTime();
      dispatch(A.userSessionData({ dateFrom, dateTo }));
    },
    []
  );

  useEffect(() => {
    if (address) onFetchSession();
  }, [onFetchSession, address]);

  const { dateTo } = state;
  useEffect(() => {
    const follow = () => { if (!chosen.current && Date.now() > dateTo.getTime()) onFetchSession(); };
    // A device can sleep through midnight, so look again when the page comes back.
    const timer = window.setInterval(follow, 60_000);
    window.addEventListener("focus", follow);
    document.addEventListener("visibilitychange", follow);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", follow);
      document.removeEventListener("visibilitychange", follow);
    };
  }, [dateTo, onFetchSession]);

  return (
    <Provider
      value={{
        ...state,
        dispatchUserSessionData,
      }}
    >
      {children}
    </Provider>
  );
};
