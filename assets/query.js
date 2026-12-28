/*

quicksearch-preprint (c) by Brandon Sike

quicksearch-preprint is licensed under a
Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International License.

You should have received a copy of the license along with this
work. If not, see <https://creativecommons.org/licenses/by-nc-sa/4.0/>.
 
*/

// Source - https://stackoverflow.com/a/7951947
// Posted by Tim Down, modified by community. See post 'Timeline' for change history
// Retrieved 2026-12-27, License - CC BY-SA 3.0

var parseXml;

if (typeof window.DOMParser != "undefined") {
    parseXml = function(xmlStr) {
        return ( new window.DOMParser() ).parseFromString(xmlStr, "text/xml");
    };
} else if (typeof window.ActiveXObject != "undefined" &&
       new window.ActiveXObject("Microsoft.XMLDOM")) {
    parseXml = function(xmlStr) {
        var xmlDoc = new window.ActiveXObject("Microsoft.XMLDOM");
        xmlDoc.async = "false";
        xmlDoc.loadXML(xmlStr);
        return xmlDoc;
    };
} else {
    throw new Error("No XML parser found");
}

// end stack overflow code

// date formatter
const dateFormatterQuery = new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

// nice date formatter
const dateFormatterNice = new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
})

// request results to useful things
const requestToDisplayMap = new Map();
requestToDisplayMap.set("title", "title");
requestToDisplayMap.set("summary", "abstract");
requestToDisplayMap.set("id", "arxivLink");

//

const apiBaseURL = "https://github-preprint-cors-proxy.brandonsiketndt.workers.dev/";

// query API
async function performSearch(queryString) {
    console.log(apiBaseURL + "?search_query=" + queryString);
    const response = await fetch(
        apiBaseURL + "?search_query=" + queryString
        );
    if (!response.ok) {
        throw new Error(`HTTP error: ${response.status}`);
    }
    const text = await response.text();
    return text;
}

// clear out the results <section>
function resetResults() {
    const resultsSection = document.getElementById("results-section");
    // while children exist, remove the last
    while (resultsSection.firstChild) {
        resultsSection.removeChild(resultsSection.lastChild);
    }
}

// add an element to say that the request was sent
function addLoadingMessage() {
    const resultsSection = document.getElementById("results-section");

    const loadingEl = document.createElement("p");
    loadingEl.textContent = "Request sent.";
    resultsSection.appendChild(loadingEl);
}

// add an element if no papers were found.
function addNothingMessage() {
    const resultsSection = document.getElementById("results-section");

    const emptyEl = document.createElement("p");
    emptyEl.textContent = "No results found.";
    resultsSection.appendChild(emptyEl);
}

// add an element if an error was encountered.
function addErrorMessage(errorText) {
    const resultsSection = document.getElementById("results-section");

    const errorEl = document.createElement("p");
    errorEl.textContent = "Error encountered: " + errorText;
    resultsSection.appendChild(errorEl);

}

function addResult(title, link, authors, abstract, publishedDate) {
    // get <section> element that will hold results
    const resultsSection = document.getElementById("results-section");
    // create a div to hold this specific paper
    const resultDiv = document.createElement("div");
    resultDiv.setAttribute("class", "paper-div");
    // add the new div to the <section>
    resultsSection.appendChild(resultDiv);

    // title element
    const titleEl = document.createElement("h2");
    titleEl.textContent = title;
    resultDiv.appendChild(titleEl);

    // arXiv link element
    const linkEl = document.createElement("a");
    linkEl.textContent = link;
    linkEl.setAttribute("href", link);
    resultDiv.appendChild(linkEl);

    // date element
    const dateEl = document.createElement("p");
    dateEl.textContent = "Uploaded " + dateFormatterNice.format(publishedDate);
    resultDiv.appendChild(dateEl);

    // author list element
    const authorEl = document.createElement("p");
    authorEl.textContent = authors.join(", ");
    resultDiv.appendChild(authorEl);

    // abstract element
    // expand/collapse
    const abstractEl = document.createElement("details");
    abstractEl.setAttribute("class", "abstract-details")
    resultDiv.appendChild(abstractEl);
    // preview is first 20 characters
    const abstractSummary = document.createElement("summary");
    abstractSummary.textContent = "Abstract: " + abstract.substring(0,20) + "...";
    abstractEl.appendChild(abstractSummary);
    // actual abstract
    const abstractInner = document.createElement("p");
    abstractInner.textContent = abstract;
    abstractEl.appendChild(abstractInner);
}

function searchAction() {
    // clear the HTML section?
    resetResults();

    // say we're searching
    addLoadingMessage();

    // get number of days to look back
    var daysBack = parseInt(document.getElementById("search-days-back").value);
    // today
    const todayNow = new Date();
    // num days backwards
    var minDate = new Date();
    minDate.setDate(minDate.getDate() - daysBack);
    // format them
    
    const minDateParts = dateFormatterQuery.formatToParts(minDate);
    const minPartValues = Object.fromEntries(minDateParts.map(({ type, value }) => [type, value]));
    const minDateStr = minPartValues.year + minPartValues.month + minPartValues.day;
    
    const maxDateParts = dateFormatterQuery.formatToParts(todayNow);
    const maxPartValues = Object.fromEntries(maxDateParts.map(({ type, value }) => [type, value]));
    const maxDateStr = maxPartValues.year + maxPartValues.month + maxPartValues.day;

    // limit category?
    const limitSetting = document.getElementById("limit-category").value;

    var catLimiter = "+AND+cat:" + limitSetting;
    if (limitSetting == "--all-astro-ph") {
        // NOTE not future-proof
        catLimiter = "+AND+%28cat:astro-ph.GA+OR+cat:astro-ph.CO+OR+cat:astro-ph.EP+OR+cat:astro-ph.HE+OR+cat:astro-ph.IM+OR+cat:astro-ph.SR%29";
    } else if (limitSetting == "--none") {
        catLimiter = "";
    }

    // perform search query
    var keyword = document.getElementById("search-keyword").value;
    // url necessities
    keyword = keyword.replaceAll(" ", "+");
    keyword = keyword.replaceAll('"', "%22");
    const builtQuery = "%28ti:"+keyword+"+OR+abs:"+keyword+"%29+AND+submittedDate:[" + minDateStr + "0600+TO+" + maxDateStr + "0600]" + catLimiter;
    
    //console.log(builtQuery);

    performSearch(builtQuery).then(textRes => {
        const xRes = parseXml(textRes);

        // clear loading message
        resetResults();
        // pick out paper entries
        const paperList = [];
        for (const child of xRes.documentElement.childNodes) {
            if (child.nodeName == "entry") {
                //console.log(child);
                // NOTE there may be a more efficient way to do this;
                // however, this way just parses all of the children once

                const thisPaper = new Map();
                thisPaper.set("authors", []);
                thisPaper.set("arxivLink", "");
                thisPaper.set("title", "");
                thisPaper.set("abstract", "");
                thisPaper.set("publishedDate", "");

                // pick out paper attributes
                for (const innerChild of child.childNodes) {
                    switch (innerChild.nodeName) {
                        case "title":
                        case "summary":
                        case "id":
                            // title, summary, and id are all simple get-set
                            // but i use different conventions, and `requestToDisplayMap` converts
                            thisPaper.set(
                                requestToDisplayMap.get(innerChild.nodeName),
                                innerChild.textContent
                            );
                            break;
                        case "updated":
                            thisPaper.set("publishedDate", new Date(innerChild.textContent));
                            break;
                        case "author":
                            var authorName = innerChild.textContent;
                            authorName = authorName.replaceAll("\n", "");
                            authorName = authorName.trim();
                            thisPaper.get("authors").push(authorName);
                            break;
                    }
                }

                // insert it into the list, in descending date order
                var added = false;
                if (paperList.length >= 1) {
                    // check if it belongs at the front
                    if (thisPaper.get("publishedDate") > paperList[0].get("publishedDate")) {
                        paperList.unshift(thisPaper);
                        added = true;
                    } else {
                        // loop through all neighbors and see if this paper belongs between them
                        for (var li = 0; li < paperList.length - 1; li++) {
                            if ((!added) 
                                && (thisPaper.get("publishedDate") < paperList[li].get("publishedDate"))
                                && (thisPaper.get("publishedDate") > paperList[li+1].get("publishedDate"))) {

                                // this code inserts the new item between the two checked items
                                paperList.splice(li+1, 0, thisPaper);
                                added = true;
                            }
                        }
                    }
                } 
                // if this item hasn't been added yet, it must belong at the end
                if (!added) { 
                    paperList.push(thisPaper);
                }
            } // entry filter
        } // loop through child nodes of request

        // check if nothing was found.
        if (paperList.length == 0) {
            addNothingMessage();
        } else {
            // we found something
            // add them all to the HTML document, in date order
            for (const paperItem of paperList) {
                addResult(
                    paperItem.get("title"), 
                    paperItem.get("arxivLink"), 
                    paperItem.get("authors"), 
                    paperItem.get("abstract"), 
                    paperItem.get("publishedDate")
                );
            }
        }
        
    }).catch(err => {
        // if an error was encountered, notify the user
        resetResults();
        addErrorMessage(err.toString())
    });
}

// submit button event listener
document.getElementById("search-form").addEventListener('submit', function (event) {
    event.preventDefault(); //prevent it from refreshing the page.
    searchAction();
});