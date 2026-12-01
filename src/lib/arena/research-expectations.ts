export type ResearchExpectation = { direction: "china" | "western"; explanation: string; source: string; title: string };

const li = { source: "https://ris.utwente.nl/ws/files/287498030/10.1109_procomm53155.2022.00023.pdf", title: "Li, Karreman and de Jong (2022), literature review" };
const alexander = { source: "https://nikthompson.com/PDF/Alexander-Thompson-2016-Cultural-translation-of-websites.pdf", title: "Alexander, Thompson and Murray (2017)" };

export const researchExpectations: Record<string, ResearchExpectation> = {
  text_blocks: { direction: "china", explanation: "The review describes denser Chinese websites with more visible items. Our HTML text-block count is only a rough related proxy, not the same measure.", ...li },
  visible_elements_first_screen: { direction: "china", explanation: "The review reports denser Chinese websites with more items. Our HTML element count also includes structural containers and is not equivalent to their measure.", ...li },
  nav_items: { direction: "china", explanation: "The study found more visible main-menu links on Chinese than Australian websites. We count links and buttons across headers and navigation, a broader measure; Australian sites are not US sites.", ...alexander },
  has_hover_menu: { direction: "western", explanation: "The study found dynamic main menus more often on Australian than Chinese websites. Our hover test is different, and Australian sites are not US sites.", ...alexander },
  footer_links: { direction: "western", explanation: "The review reports footer navigation more often on Western websites. Our count of footer links is related but not identical.", ...li },
  css_animated_elements: { direction: "china", explanation: "The review reports more animation and active media on Chinese websites in several studies. Our CSS animation count measures only part of that behavior.", ...li },
  saturation: { direction: "western", explanation: "The review reports lower saturation on Chinese websites in the cited studies. Our screenshot calculation is not necessarily the same as theirs.", ...li },
};
