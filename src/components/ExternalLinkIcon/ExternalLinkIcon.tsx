import { ReactNode } from "react";

import styles from "./ExternalLinkIcon.module.css";

interface ExternalLinkIconProps {
  link: string;
  ariaLabel: string;
  children: ReactNode;
}

function ExternalLinkIcon({ link, ariaLabel, children }: ExternalLinkIconProps) {
  return (
    <a className={styles.link} target='_blank' rel='noopener noreferrer' href={link} aria-label={ariaLabel}>
      {children}
    </a>
  );
}

export default ExternalLinkIcon;
