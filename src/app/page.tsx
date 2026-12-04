import { ContourMap } from "@/components/contour-map";
import { Belts, Footer, Ice, Mountain, Routes, Sources, Summits } from "@/components/sections";
import { Stage } from "@/components/stage";

export default function Page() {
  return (
    <>
      <a href="#climb" className="skip-link kicker">
        Skip to the climb
      </a>
      <main>
        <Stage poster={<ContourMap />} />
        <Mountain />
        <Summits />
        <Belts />
        <Routes />
        <Ice />
        <Sources />
      </main>
      <Footer />
    </>
  );
}
