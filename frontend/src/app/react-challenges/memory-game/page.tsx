/*
Challenge: Memory Card Game

Overview:
Create a memory card game where cards are hidden, can be flipped to reveal matches, and track user clicks.

Requirements:
- Display a grid of hidden cards.
- Shuffle the cards at the start of each new game.
- Clicking a card reveals its content.
- If two revealed cards match, keep them visible as matched.
- If two revealed cards do not match, hide them again after 1 second.
- Prevent clicking a third card while two non-matching cards are visible.
- Include a reset button that hides all cards and resets the click counter.
- Display the total number of clicks in the UI.
- Add aria-labels 'Card visible' and 'Card hidden'.

Notes:
- Focus on managing the state of each card (hidden, revealed, matched).
- Think about how to track clicks and update the counter as the user interacts.
- Handle the timing of hiding non-matching cards carefully to avoid race conditions.
- Make sure the UI updates correctly when the game is reset.
- Tests check aria-labels, so make sure to add them.

Tests:
- renders all cards hidden initially
- clicking a card shows it
- matching cards remain visible and matched
- non-matching cards hide after 1 second
- cannot click a third card while two non-matching cards are visible
- reset button hides all cards and resets clicks
*/

'use client';

import { Box, Typography,Button } from '@mui/material';

import { useState } from 'react';


interface Card{
  id:number,
  value:string,
  isFlipped:boolean,
  isMatched:boolean
}

const createShuffleDeck=()=>{

const cards=Array.from({length:6},(_,i)=>i+1);

let duplicates=cards.map((item)=>( [item ,item]))

let flattedarray=duplicates.flat()

console.log(cards)

console.log(duplicates)

console.log(flattedarray)


for (let i=flattedarray.length-1; i>0;i--){
    let j=Math.floor(Math.random()*(i+1));


[flattedarray[i], flattedarray[j]] = [flattedarray[j], flattedarray[i]];
}


return flattedarray.map((num, index) => ({
  id: index,
  value: String(num),
  isFlipped: false,
  isMatched: false,
}));

}

export default function MemoryGamePage() {



const [cards,setCards]=useState<Card[]>(()=>createShuffleDeck())

const [selectedIds,setSelectedIds]=useState<number[]>([])

const [clicks,setclickș]=useState<number>(0);

const [isLocked,setIslocked]=useState<boolean>(false)




  return (
    <Box sx={{ p: 3 }}>

      Clicks:{clicks}
      <Button variant='contained'>Reset</Button>
      <Typography variant="h4" fontWeight="bold">
        Memory Card Game Challenge
      </Typography>










    </Box>
  );
}
