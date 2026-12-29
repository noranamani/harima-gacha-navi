"use strict";
// Only verified store-to-list bindings are needed for the regional product feed.
(function(){
  const links=new Map(window.HARIMA_REGIONAL_ROWS.map(({name,url})=>[name,url]));
  window.HARIMA_REGIONAL={
    url:name=>links.get(name),
    include(shops){for(const [name,url] of links)shops.set(name,url);}
  };
})();
