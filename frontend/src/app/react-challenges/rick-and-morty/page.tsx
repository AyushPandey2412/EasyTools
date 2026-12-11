/*
Challenge: Rick & Morty Characters & First Episode

Overview:
Practice fetching data from the Rick & Morty API and displaying character names along with their first episode titles.

Requirements:
- Fetch characters from the Rick & Morty API:
  https://rickandmortyapi.com/api/character/?page=${page}
- Display the first 20 characters from page 1 when the app loads.
- Include a Load More action to fetch and append the next page of characters.
- For each character, perform an additional request to the character's first episode URL (character.episode[0]) and display that episode's title next to the character.
- Render each character (with its episode title) using a CharacterCard component.
- Handle loading state correctly (show a "Loading..." indicator while fetching).
- Handle errors gracefully:
  - If fetching characters fails, display an error message.
  - If fetching any episode fails, ignore that episode and continue without breaking the app.

Notes:
- Fetch episode titles in parallel to improve performance.
- Keep all fetched characters in a single state array to simplify pagination.
- Make sure loading additional pages does not reset previously loaded characters.

Tests:
- renders 20 characters from the API
- loads more characters when clicking Load More
- fetches episode titles for each character
- fetches episode titles in parallel
- shows loading indicator while fetching characters
- shows error message when fetching fails
*/

'use client';

import { Box, Button, Typography } from '@mui/material';
import {  useEffect, useState } from 'react';


interface locations{
  name:string;
  url:string
}


interface char{
  id:number;
  image:string;
  name:string
  episode:string[]
  location:locations;
  status:string;
  species:string;
 episodeTitle?:string;
}

export default function RickAndMortyPage() {

const [page,setPage]=useState(1)

const [char,setChar]=useState<char[]>([]);

const [loading ,setLoading]=useState(true)


const [error, setError] = useState("");

  

const  handleData= async (pagenum:number)=>{

  setLoading(true);
  setError("")

  try {
    const response= await fetch(`https://rickandmortyapi.com/api/character/?page=${pagenum}`)
    if (!response.ok) {
      throw new Error("Failed to fetch characters");
    }

    const data=await response.json()

    const {results}=data;

    const charpromise=results.map(async(item:char)=>{
      try {
        const firstepisodeurl=item.episode[0]
        if (!firstepisodeurl) return item;

        const firstepisodeTiele= await fetch(firstepisodeurl);
        const episodeData = await firstepisodeTiele.json();

        return {
          ...item,
          episodeTitle:episodeData.name
        }
      } catch {
        return item
      }
    })

    const allepisodepromise= await Promise.all(charpromise);
    setChar((prev)=>[...prev,...allepisodepromise])
  } catch {
    setError("Failed to load characters")
  } finally {
    setLoading(false)
  }
}


useEffect(()=>{
handleData(1)  
},[])


const handleLoad=()=>{
  const nextpage=page+1;
  setPage(nextpage)
  handleData(nextpage)
}



  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" fontWeight="bold">
        Rick &amp; Morty Challenge
      </Typography>
      {error && <Typography color="error">{error}</Typography>}
      {loading && <Typography>Loading...</Typography>}
  {
    char.map((item)=>(

<Box key={item.id}>
<Typography>{item.name}</Typography>
<Typography>{item.episode.length || "null"}</Typography>

<Typography>{item.location.name}</Typography>
<img src={item.image} alt={item.image}/>


<Typography>{item.status}</Typography>
<Typography>{item.species}</Typography>


<Typography>{item.episodeTitle}</Typography>
  </Box>
    ))
  }
      <Button onClick={handleLoad} disabled={loading}>Load More</Button>
    </Box>
  );
}
