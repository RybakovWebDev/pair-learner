import { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, ChevronRight, Globe, HelpCircle, Home, Linkedin, Mail, Shield } from "react-feather";

import styles from "./Settings.module.css";

import { donationLinks, SOCIAL_LINKS, supportEmail } from "@/constants";
import { useCurrentYear } from "@/hooks/useCurrentYear";

const socialLink = (slug: string) => SOCIAL_LINKS.find((link) => link.slug === slug)!.href;

/** What the footer says on the home page, as a card: these pages have no footer, like the app's. */
function About() {
  const year = useCurrentYear();

  return (
    <div className={styles.about}>
      <div className={styles.site}>
        <div className={styles.name}>
          <Image src='/icon-192x192.png' alt='' width={44} height={44} />
          <p>
            <strong>Pair Learner</strong>
            <span className={styles.detail}>© {year} Andrey Rybakov</span>
          </p>
        </div>
        <div className={styles.tips}>
          <p>Enjoying Pair Learner? Support it with a donation ❤️</p>
          <a href={donationLinks.paypal} target='_blank' rel='noopener noreferrer'>
            PayPal
          </a>
          <a href={donationLinks.kofi} target='_blank' rel='noopener noreferrer'>
            Ko-Fi
          </a>
        </div>
      </div>
      <PageRow href='/' icon={<Home size={20} />} title='Home' />
      <PageRow href='/privacy' icon={<Shield size={20} />} title='Privacy policy' />
      <PageRow href='/support' icon={<HelpCircle size={20} />} title='Support' />
      <OutsideRow
        href={`mailto:${supportEmail}`}
        icon={<Mail size={20} />}
        title='Contact support'
        detail={supportEmail}
      />
      <OutsideRow href={socialLink("website")} icon={<Globe size={20} />} title="Developer's website" />
      <OutsideRow href={socialLink("linkedin")} icon={<Linkedin size={20} />} title='Developer on LinkedIn' />
    </div>
  );
}

interface RowProps {
  href: string;
  icon: ReactNode;
  title: string;
  detail?: string;
}

const PageRow = ({ href, icon, title }: RowProps) => (
  <Link href={href} className={styles.link}>
    {icon}
    {title}
    <ChevronRight size={18} aria-hidden='true' />
  </Link>
);

const OutsideRow = ({ href, icon, title, detail }: RowProps) => (
  <a href={href} className={styles.link} {...(!href.startsWith("mailto:") && { target: "_blank", rel: "noopener noreferrer" })}>
    {icon}
    <span>
      {title}
      {detail && <span className={styles.detail}>{detail}</span>}
    </span>
    <ArrowUpRight size={18} aria-hidden='true' />
  </a>
);

export default About;
