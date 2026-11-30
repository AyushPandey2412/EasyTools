'use client';
import {useState,useRef} from 'react'
import { Box, Button, Typography } from '@mui/material';

export default function CounterPage() {

const [counter,setcounter]=useState(0)


const myRef=useRef(0);

const handleIncrement=()=>{
  setcounter((prev)=>prev+1)
}


const handleIncremntRef=()=>{
   myRef.current+=1;
}


const handleDecrementRef=()=>{
  myRef.current+=-1
}

const handleDecrement=()=>{
  setcounter((prev)=>prev-1)
}
  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" fontWeight="bold">
        Counter Challenge
      </Typography>


      <Typography>
        {counter}
      </Typography>

      <Typography>

{myRef.current}

      </Typography>


<Button onClick={handleIncrement}>+</Button>
<Button onClick={handleDecrement}>-</Button>
<Button onClick={handleIncremntRef}>+Ref</Button>
<Button onClick={handleDecrementRef}>-Ref</Button>


    </Box>
  );
}
