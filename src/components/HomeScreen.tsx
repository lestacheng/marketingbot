"use client";

import { Calendar } from "./Calendar";
import { Composer } from "./Composer";
import { FailedPostsBanner } from "./FailedPostsBanner";
import { Gallery } from "./Gallery";
import { useStudio } from "./studio-context";

export function HomeScreen() {
  const { data, loading, error, reload } = useStudio();
  if (!data && loading) {
    return (
      <div className="skeleton" aria-hidden>
        <div />
        <div />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="page">
        <h1>Studio unavailable</h1>
        <p className="lede">{error || "Could not open the studio."}</p>
        <button className="btn" type="button" onClick={() => reload()}>
          Try again
        </button>
      </div>
    );
  }
  return (
    <div className="home" data-ready="true" data-testid="home">
      <aside className="composer-rail card" data-testid="studio">
        <Composer />
      </aside>
      <div className="home-main">
        <FailedPostsBanner posts={data.posts} />
        <section className="card gallery-panel">
          <div className="panel-head">
            <h2>Results</h2>
            <p>Latest generations and samples</p>
          </div>
          <Gallery assets={data.assets} />
        </section>
        <Calendar posts={data.posts} />
      </div>
    </div>
  );
}
