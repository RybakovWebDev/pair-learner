import styles from "./Shimmer.module.css";

/** A soft band that sweeps across whatever it's in (which has to be positioned): its content is still loading. */
const Shimmer = () => <span className={styles.shimmer} aria-hidden='true' />;

export default Shimmer;
