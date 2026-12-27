import { Layout } from "antd";
import type { JSX } from "react";
import logoMarkLight from "./assets/logo-mark-light.svg";
import logoMarkDark from "./assets/logo-mark.svg";
import { Favorites, RecentlyViewed } from "./components/HomeSections";
import SchemaSearch from "./components/SchemaSearch";
import SiteDetails, { hasSiteDetails } from "./components/SiteDetails";
import ThemeToggle from "./components/ThemeToggle";
import { useSchemaIndex, useSiteInfo } from "./context/data";
import { useTheme } from "./context/theme";
import { groupByNamespace } from "./schema/schemaIndex";
import { DEFAULT_TITLE } from "./schema/siteInfo";

const Home = (): JSX.Element => {
    const { Content } = Layout;
    const index = useSchemaIndex();
    const site = useSiteInfo();
    const namespaceCount = groupByNamespace(index).length;
    const { mode } = useTheme();

    return (
        <Layout className="home">
            {/* First, as it is at the top; the search box still takes the focus. */}
            <ThemeToggle />
            <Content className="home-content">
                {/* Decorative: the wordmark below it already gives the name. */}
                <img src={mode === "dark" ? logoMarkDark : logoMarkLight} className="home-mark" alt="" />
                <h1 className="home-wordmark">{site.title ?? DEFAULT_TITLE}</h1>
                {index.size === 0 ? (
                    <>
                        <h2 className="home-prompt">No schemas were found</h2>
                        <p className="home-note">Schema files (<code>.avsc</code>) go in the schema folder.</p>
                    </>
                ) : (
                    <>
                        <h2 className="home-prompt">Start by selecting or searching for a schema</h2>
                        <SchemaSearch
                            className="home-search"
                            placeholder="Search for a schema"
                            size="large"
                            autoFocus
                        />
                        <p className="home-stats">
                            {index.size} {index.size === 1 ? "schema" : "schemas"} across {namespaceCount} {namespaceCount === 1 ? "namespace" : "namespaces"}
                        </p>
                        <Favorites />
                        <RecentlyViewed />
                    </>
                )}
            </Content>
            {/* A site with nothing of its own to say keeps the home page bare. */}
            {hasSiteDetails(site) && (
                <footer className="home-footer">
                    <SiteDetails />
                </footer>
            )}
        </Layout>
    );
};

export default Home;
