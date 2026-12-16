import { ButtonHTMLAttributes, ReactNode } from "react";

import styles from "./ActionButton.module.css";

import Spinner from "../Spinner";

interface ActionButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: ReactNode;
  /** For actions that delete something. */
  danger?: boolean;
  /** Shows a spinner in place of the icon and can't be pressed. */
  busy?: boolean;
}

/** A full-width button with an icon and words. */
function ActionButton({ icon, danger, busy, disabled, children, ...props }: ActionButtonProps) {
  return (
    <button
      type='button'
      {...props}
      className={styles.button}
      data-danger={danger || undefined}
      disabled={disabled || busy}
    >
      {busy ? <Spinner margin='0' height='20px' width='20px' borderWidth='2px' /> : icon}
      {children}
    </button>
  );
}

export default ActionButton;
