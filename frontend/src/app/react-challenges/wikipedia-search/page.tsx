/*
Challenge: Wikipedia Search App

Overview:
Build a Wikipedia search app that fetches results from the Wikipedia API, displays them, and keeps track of the last 5 search terms with timestamps.

Requirements:
- Implement a search form that fetches results from the Wikipedia OpenSearch API:
  https://en.wikipedia.org/w/api.php?action=opensearch&search=SEARCH_TERM&format=json&origin=*
- Display the search results as clickable links that open in a new tab.
- Track the last 5 search terms with timestamps.
- Do not duplicate terms; if a term is searched again, move it to the most recent position.
- Only keep the most recent 5 terms.
- Clear the search input after submitting a search.

Notes:
- Focus on handling the form submission properly.
- Use toLocaleString() to format timestamps in a readable way.
- Think about how to manage and update the search history efficiently.
- Ensure links open safely in a new tab (target="_blank" and rel="noopener noreferrer").

Tests:
- fetches and displays results
- clears the input after submitting a search
- keeps only the last 5 search terms without duplicates
- does not duplicate a search term but moves it to the end
*/

'use client';


import { useState } from 'react';

import { Box, Typography,Button,TextField } from '@mui/material';
import Link from 'next/link';


interface SearchResults{
title:string;
url:string;
}


interface HistoryItem{
term:string,
timestamp:string;

}

export default function WikipediaSearchPage() {


const [query,setQuery]=useState('');
const [results,setResults]=useState<SearchResults[]>([]);
const [history,setHistory]=useState<HistoryItem[]>([])

  const handleSearch=async (e:React.FormEvent)=>{
    e.preventDefault()

    if(!query.trim()) return;



const res=await fetch(
   `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(query)}&format=json&origin=*`
);

const data=await res.json();


const titles:string[]=data[1] || [];
const urls: string[] = data[3] || [];


const formattedResults=titles.map((title,index)=>(

{
  title:title,
  url:urls[index]
}

))

setResults(formattedResults)

setHistory((prev)=>{
  const filtered=prev.filter((item)=>item.term.toLocaleLowerCase() !== query.trim().toLocaleLowerCase());

  const updated=[...filtered,{term:query.trim(),timestamp:new Date().toLocaleString()}]

  return updated.slice(-5)
})

setQuery("")
console.log(data)

  }



  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" fontWeight="bold">
        Wikipedia Search Challenge
      </Typography>


      <form onSubmit={handleSearch}>
        <TextField value={query} onChange={(e)=>setQuery(e.target.value)}/>

        <Button type='submit' variant='contained' >Search</Button>




      </form>


      {
        results.map((item)=>(

<Box sx={{mt:3,display:'flex', flexDirection:'column', gap:1}} key={item.url}>

<Link key={item.url} href={item.url} target='_blank' rel="noopener noreferrer">{item.title}</Link>

</Box>

        ))
      }

      {history.length > 0 && (
        <Box sx={{ mt: 4 }}>
          <Typography variant="h6" fontWeight="bold">
            Search History
          </Typography>
          {history.map((item) => (
            <Typography key={item.term}>
              {item.term} - {item.timestamp}
            </Typography>
          ))}
        </Box>
      )}
    </Box>
  );
}
