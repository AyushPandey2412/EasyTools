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

import { Box, Typography } from '@mui/material';



export default function WikipediaSearchPage() {


const [query,setQuery]=useState('');
const [results,setResults]=useState<string[]>([]);
const [history,setHistory]=useState<string[]>([])

  const handleSearch=async (e:React.FormEvent)=>{
    e.preventDefault()
const res=await fetch(
   `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(query)}&format=json&origin=*`
);

const data=await res.json();


  }



  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" fontWeight="bold">
        Wikipedia Search Challenge
      </Typography>
    </Box>
  );
}
