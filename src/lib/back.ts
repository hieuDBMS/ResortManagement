"use client";

import { useEffect, useReducer, useRef } from "react";

/**
 * "Back" closes what lies on top, as in an app on the phone (FR-Q15): a sheet or a search
 * over the screen is a step in the browser's history. Without it, the back button or the
 * swipe from the edge left the page although the guest only wanted to close the sheet.
 *
 * `depth` is how many layers lie on the screen, `onBack` closes the top one. A layer that
 * is closed on the screen takes its step out of the history again, so the next "back"
 * leaves the page and is never without an effect.
 */
export function useBackLayers(depth: number, onBack: () => void) {
  /** Steps that this hook has put in the history. */
  const steps = useRef(0);
  /** Steps back that it takes itself: nobody pressed "back". */
  const own = useRef(0);
  const back = useRef(onBack);
  /** Asks again after "back": a layer may have stayed, such as an order being sent. */
  const [asked, askAgain] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    back.current = onBack;
  });

  useEffect(() => {
    let settle: ReturnType<typeof setTimeout> | undefined;
    const onPop = () => {
      if (own.current > 0) {
        own.current -= 1;
      } else if (steps.current > 0) {
        steps.current -= 1;
        back.current();
        askAgain();
      }
      // Safari asks for it only after this event: at once, it would still move the list.
      clearTimeout(settle);
      settle = setTimeout(() => {
        if (steps.current === 0) window.history.scrollRestoration = "auto";
      }, 300);
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      clearTimeout(settle);
    };
  }, []);

  useEffect(() => {
    const { history } = window;
    if (steps.current < depth) {
      // The list stays where it is: only the layer goes.
      history.scrollRestoration = "manual";
      while (steps.current < depth) {
        history.pushState(null, "");
        steps.current += 1;
      }
    } else if (steps.current > depth) {
      const away = steps.current - depth;
      steps.current = depth;
      own.current += 1;
      history.go(-away);
    }
  }, [depth, asked]);
}
