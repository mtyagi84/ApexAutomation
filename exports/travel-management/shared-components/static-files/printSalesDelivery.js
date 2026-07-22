//Fetch data and call Print procedure
function fetchSalesData(pInvoiceNo,pInvoiceDate){
    
    if(pInvoiceNo == ''){
        apex.message.alert('Please Select Invoice No')
        return
    }

    if(pInvoiceDate == ''){
        apex.message.alert('Please Select Invoice Date')
        return
    }
    
    apex.item('P609_VF_INVOICENO').setValue(pInvoiceNo)
    apex.item('P609_DF_INVOICEDATE').setValue(pInvoiceDate)

    timelineBusySpinner = apex.util.showSpinner( $( '#GRID1' ) );
    var rowData = [];
    apex.server.process( "PRINT", {
    x01: '',
    f01: '',
    pageItems: "#P609_VF_INVOICENO,#P609_DF_INVOICEDATE"
    },
    {
    dataType: "text", // default is json
    success: function( pdata )  {
        timelineBusySpinner.remove();
    console.log('Got pdata')  
    console.log(pdata)
    pdata = JSON.parse(pdata);
    if ( pdata.hasOwnProperty('Success') )
        {
            
            if (pdata.Success.length != 0 ) {
               pdata.Success.forEach((data) => {
               rowData.push(data);
                                    })
            }
        }
        },

    error: function( jqXHR, textStatus, errorThrown ) {
    console.log('Error in Json');
    console.log(errorThrown);
    

    }
} 
).then( function() {
   
     generateDeliveryPDF(rowData)
 }
);
}

//print function 
function generateDeliveryPDF(rowData) {

    //console.log('pirnting');
    //console.log(rowData[0])

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({
      orientation: 'p',
      unit: 'in',
      format: 'a4',
      putOnlyUsedFonts:true,
      floatPrecision: 16 // or "smart", default is 16
     });
     
     var lpagewidth     = doc.internal.pageSize.getWidth() ;
     var lpagehight     = doc.internal.pageSize.getHeight(); 
     var startx         = .5;
     var reportHeadingY ;
     var numberOfLine             = 0;
     var startPerpendicularLine   = 0;
     

     //Prin Heading on First page and return Heading height
     reportHeadingY = reportDeliveryPageHeader(doc,(lpagehight/2)+.5,rowData[0]);
     printRecordsfromJson(doc,reportHeadingY,rowData);   
     reportHeadingY = reportDeliveryPageHeader(doc,.5,rowData[0]);
    printRecordsfromJson(doc,reportHeadingY,rowData);   
    
    






     setDeliveryPageNo(doc,rowData[0]); // Passng only one row of data
     var repName = rowData[0].VF_INVOICENO+'.pdf';
     //doc.save(repName);   
     doc.output('dataurlnewwindow');             
};  








function reportDeliveryPageHeader(doc,starty,rowData){
     var lpagewidth = doc.internal.pageSize.getWidth() ;
     var lpagehight = doc.internal.pageSize.getHeight(); 
     var startx = .5;
     var companyInfoY ;
     var reportInfoY ;
     var clientInfoY ;
     var logoimghight = 0;
     var logoimgwidth = 0;
     var marginforline =.01;
     var headingFontSize = 18; //This unit is not Inch --(Divide by 72 to convert in inch)
     var CompanyName           = rowData.VF_COMPANYNAME;
     var CompanyAddress        = rowData.VF_ADDRESS;
     var reportName            = 'Delivery Note';
     var subreportName1        = 'Delivery No: '+ rowData.VF_INVOICENO;  
     var subreportName2        = 'Delivery Date: '+ rowData.DF_INVOICEDATE;  
     var DeptartmentName       = '';
     var storeName               = 'Store Name: ' + rowData.VF_STORENAME;
     var customerName            = 'Customer Name: '  + rowData.VF_CUSTOMERNAME;
     var Remark                  = 'Remarks: '+ rowData.VF_REMARKS;  

     var rect1StartX ;
     var rect1StartY ;
     var rect1Height ;
     var rect1Width  ;
     var copystarty  = starty;


    //setFont(fontName, fontStyle, fontWeight)
    
   
    //Lines at the Top and bottom of the page 
    doc.setLineWidth(.005);
    doc.line(startx, starty ,  (lpagewidth - startx), starty);
    doc.line(startx, lpagehight/2-starty ,  (lpagewidth - startx), lpagehight/2-starty); 

    /*//report Logo 
    var logo = new Image();
    console.log(rowData.VF_LOGOPATH);
    logo.src ='#APP_FILES#Login_4.jpg';// rowData.VF_LOGOPATH; 
    doc.addImage(logo,  startx , starty, logoimgwidth, logoimghight);
    */
    //Company name
    textlines = doc.setFontSize(headingFontSize).splitTextToSize(CompanyName, 3);
    doc.text(textlines,startx+logoimgwidth+.002,starty+(headingFontSize/72),{align:"left"});
    starty += (textlines.length)*(headingFontSize/72);

    //company Address
    headingFontSize = 14;
    textlines = doc.setFontSize(headingFontSize).splitTextToSize(CompanyAddress, 3);
    doc.text(textlines,startx+logoimgwidth+.002,starty+(headingFontSize/72),{align:"left"});
    starty += (textlines.length)*(headingFontSize/72);


    starty = Math.max(starty,logoimghight+.5) ;
    headingFontSize = 12;
    starty += headingFontSize/72;


    starty += .10;

   
    doc.setFillColor('gray');
    //company info ends here 
     companyInfoY = starty;
    //company info ends here 


    //report Name
    starty = copystarty;
    headingFontSize = 24;
    textlines = doc.setFontSize(headingFontSize).splitTextToSize(reportName, 3);
    doc.text(textlines,lpagewidth-.5,starty+(headingFontSize/72),{align:"right"});
    starty += ((textlines.length)*(headingFontSize/72)) * 1.2;

    //Sub report Name 1
    headingFontSize =14;
    textlines = doc.setFontSize(headingFontSize).splitTextToSize(subreportName1, 3);
    doc.text(textlines,lpagewidth-.5,starty+(headingFontSize/72),{align:"right"});
    starty += ((textlines.length)*(headingFontSize/72)) * 1.2;

     //Sub report Name 2
      textlines = doc.setFontSize(headingFontSize).splitTextToSize(subreportName2, 3);
     doc.text(textlines,lpagewidth-.5,starty+(headingFontSize/72),{align:"right"});
     starty += ((textlines.length)*(headingFontSize/72)) * 1.2;


     starty = Math.max( starty , companyInfoY,logoimghight+.5) ;

     reportInfoY = starty;
     /////////////////

     var rectStartY = starty;
     starty += (headingFontSize/72)

     //Store Name
    var textlines = doc.setFontSize(headingFontSize).splitTextToSize(storeName, 3.5);
    doc.text(textlines,startx,starty,{align:"left"});
    var custaddressY = starty;
    starty += (textlines.length)*(headingFontSize/72);

    



    // client Remakrs
    starty +=.05;
    var textlines = doc.setFontSize(headingFontSize).splitTextToSize(Remark,7);
    doc.text(textlines,startx,starty,{align:"left"});
    starty += (textlines.length)*(headingFontSize/72);
    
   var rectEndY = starty + .10; 

    rect1StartX = (startx - .10);
    rect1StartY = rectStartY;
    rect1Width  = lpagewidth-.8;
    rect1Height = rectEndY - rectStartY ;

     rectStartY = custaddressY -((headingFontSize/72)+.01);


     headingFontSize = 12;
     // To store
     textlines = doc.setFontSize(headingFontSize).splitTextToSize(customerName, 3.5);
     doc.text(textlines,4.33,custaddressY,{align:"left"});
     custaddressY += (textlines.length)*(headingFontSize/72);
     headingFontSize = 12;

   //  custaddressY += .05;
     custaddressY += .3;




     custaddressY += (textlines.length)*(headingFontSize/72);
     
     rectEndY = custaddressY;

     var rectstartx = lpagewidth-.5;
     
     doc.setFillColor('gray');

     rect1Height = Math.max(rect1Height, (rectEndY-rectStartY) ) ;
     
     doc.roundedRect(rect1StartX, rect1StartY , rect1Width, rect1Height, .10, .10);

     //doc.roundedRect(rectstartx + .10, rect1StartY  , (lpagewidth/2)-  .5 ,rect1Height, .10, .10 );

    
     //report info ends here 
      reportInfoY = starty;
     //report info ends here 

     starty = Math.max(custaddressY, reportInfoY, companyInfoY,logoimghight+.5) ;


    // clintInfo ends here
    clientInfoY = reportInfoY + starty;

    // client end 


    //insert a line after company and report info
    doc.setLineWidth(.005*5);
    doc.line(startx, starty+marginforline*15,  (lpagewidth - startx ), starty+marginforline*15);

    return starty+marginforline*15;


}

function setDeliveryPageNo(doc,rowData){
  // SET PAGE NUMBER AND DATE
  var pageallCount     = doc.internal.getNumberOfPages(); 
  var currentDate      = new Date().toLocaleDateString();
  var currentTime      = new Date().toLocaleTimeString();
  var lpagewidth       = doc.internal.pageSize.getWidth() ;
  var lpagehight       = doc.internal.pageSize.getHeight(); 
  var startx           = .5;
  var starty           = .5;
  var createdBy        = rowData.VF_CREATEDBY;  
  var approvedBy       = rowData.VF_AUTHBY;  
  var createdOn        = rowData.DF_CREATIONDATE;  
  var approvedOn       = rowData.DF_AUTHDATE;  
  var textToDisplay    = 'Created By : ' + createdBy + '  Created On : ' + createdOn + '  Approved By : ' + approvedBy + '  Approved On : ' + approvedOn; 
  
    doc.setFontSize(10);

   for (var i = 1; i <= pageallCount; i++) {
       doc.setPage(i);
       if (i > 1){
        var reportHeadingY = reportDeliveryPageHeader(doc,.5);
       }

       doc.text(textToDisplay, startx, lpagehight/2-(starty*1.1), { align: "left" });
       doc.text('Printed on ' + (currentDate + '  ' + currentTime) , lpagewidth-startx, lpagehight/2-starty + .25,{align:"right"});
       doc.text("Page " + i+' of '+pageallCount , startx, lpagehight/2-starty + .25);

       doc.text(textToDisplay, startx, lpagehight-(starty*1.1), { align: "left" });
       doc.text('Printed on ' + (currentDate + '  ' + currentTime) , lpagewidth-startx, lpagehight-starty + .25,{align:"right"});
       doc.text("Page " + i+' of '+pageallCount , startx, lpagehight-starty + .25);
       
   }
}


function printRecordsfromJson(doc,reportHeadingY,rowData){
    //drawing first table ////////////////////////////////////////////////////////////////////////////////////////////////////////////////
     var startPositionY  = reportHeadingY+.2;
     doc.setFontSize(10);
     var lineheight =10/72;
     var startx = .5
    var  lpagewidth = doc.internal.pageSize.getWidth() ;
     var lpagehight = doc.internal.pageSize.getHeight(); 
     var numberOfLine             = 0;
     var col1, col2,col3,col4,col5,col6,col7,col8;

     

          // Draw column-- save columns Y positing for future use
          col1 = startPositionY;
          col2 = startPositionY;
          col3 = startPositionY;
          col4 = startPositionY;
          col5 = startPositionY;
          col6 = startPositionY;
          col7 = startPositionY;
          col8 = startPositionY;
        
          doc.text('Sr'         , .75    , startPositionY,{align:"center"});
          doc.text('SKU Code'  , 1.50   , startPositionY,{align:"center"});
          doc.text('Item Name'  , 2.1   , startPositionY,{align:"left"});
          doc.text('Packing'    , 5.7      , startPositionY,{align:"right"}); 
          doc.text('Unit'       , 5.9    , startPositionY,{align:"left"});
          doc.text('Qty'        , 7.75      , startPositionY,{align:"right"});


          
          startPositionY = startPositionY+ lineheight;

          // Draw Line under column
          doc.setLineWidth(.005);
          doc.line(startx, startPositionY+.06,  (lpagewidth - (startx - .04)), startPositionY+.06);
          startPositionY +=.25;

     
        //loop through rawData
     for (let i = 0; i < rowData.length; i++)
     {
    
      col1 = startPositionY;
      col2 = startPositionY;
      col3 = startPositionY;
      col4 = startPositionY;
      col5 = startPositionY;
      col6 = startPositionY;
      col7 = startPositionY;
      col8 = startPositionY;
      startPerpendicularLine = startPositionY;
      

      if (startPositionY > lpagehight-(startx * 1.1)) {
         doc.addPage('a4','p');

               startPositionY =reportHeadingY+.2;
              // Draw Line under column
              doc.setLineWidth(.005);
              console.log('startx'+startx+'startPositionY'+startPositionY+'lpagewidth'+lpagewidth)
              doc.line(startx, startPositionY+.1 ,  (lpagewidth - startx), startPositionY+.1);
              startPositionY = startPositionY;

              // Draw column 
          doc.text('Sr'         , .75    , startPositionY,{align:"center"});
          doc.text('SKU Code'  , 1.50   , startPositionY,{align:"center"});
          doc.text('Item Name'  , 2.1    , startPositionY,{align:"left"});
          doc.text('Packing'    , 5.7      , startPositionY,{align:"right"}); 
          doc.text('Unit'       , 5.9    , startPositionY,{align:"left"});
          doc.text('Qty'        , 7.75      , startPositionY,{align:"right"});

              startPositionY = startPositionY+ lineheight;

              startPositionY = reportHeadingY+.5;
              col1 = startPositionY;
              col2 = startPositionY;
              col3 = startPositionY;
              col4 = startPositionY;
              col5 = startPositionY;
              col6 = startPositionY;
              col7 = startPositionY;
              col8 = startPositionY;
            
              
              doc.setFontSize(10);
              lineheight =10/72;
     }

         //Item Name --- draw longest column first so that we can check whether it will exceed page length or not 
         textlines = doc.splitTextToSize(rowData[i].VF_ITEMNAME, 3.3);
         numberOfLine = Math.max(numberOfLine,textlines.length)
         if (( (textlines.length)*(lineheight))+ startPositionY > (lpagehight-(startx * 1.1)) )
         {
          doc.addPage('a4','p');

          startPositionY =reportHeadingY+.2;
          // Draw Line under column
          doc.setLineWidth(.005);
          console.log('startx'+startx+'startPositionY'+startPositionY+'lpagewidth'+lpagewidth)
          doc.line(startx, startPositionY+.1 ,  (lpagewidth - startx), startPositionY+.1);
          startPositionY = startPositionY;

          // Draw column 
          doc.text('Sr'         , .75    , startPositionY,{align:"center"});
          doc.text('SKU Code'  , 1.50   , startPositionY,{align:"center"});
          doc.text('Item Name'  , 2.1    , startPositionY,{align:"left"});
          doc.text('Packing'    , 5.7      , startPositionY,{align:"right"}); 
          doc.text('Unit'       , 5.9    , startPositionY,{align:"left"});
          doc.text('Qty'        , 7.75      , startPositionY,{align:"right"});


          startPositionY = startPositionY+ lineheight;

          startPositionY = reportHeadingY+.5;
          col1 = startPositionY;
          col2 = startPositionY;
          col3 = startPositionY;
          col4 = startPositionY;
          col5 = startPositionY;
          col6 = startPositionY;
          col7 = startPositionY;
          col8 = startPositionY;
        
          doc.setFontSize(10);
          lineheight =10/72;
         }

        // drawing longest column - Item Name
         doc.text(textlines,2.02,col7,{align:"left"});
         col7 += (textlines.length)*(lineheight);
         //

        
        
         

        // serial Number
        textlines = doc.splitTextToSize(i+1, .5);
        numberOfLine = Math.max(numberOfLine,textlines.length)
        doc.text(textlines, .8,col1,{align:"right"});
        col1 += (textlines.length)*(lineheight);

        //Item code
        textlines = doc.splitTextToSize(rowData[i].VF_ITEMCODE, 1);
        numberOfLine = Math.max(numberOfLine,textlines.length)
        doc.text(textlines,1.1,col2,{align:"left"});
        col2 += (textlines.length)*(lineheight);



         //Packing
         textlines = doc.splitTextToSize(rowData[i].NF_PACKING, .5);
         numberOfLine = Math.max(numberOfLine,textlines.length)
         doc.text(textlines,5.6,col4,{align:"right"});
         col4 += (textlines.length)*(lineheight);

         
         //Unit
         textlines = doc.splitTextToSize(rowData[i].VF_DESCRIPTION, 1);
         numberOfLine = Math.max(numberOfLine,textlines.length)
         doc.text(textlines,5.9,col5,{align:"left"});
         col5 += (textlines.length)*(lineheight);
         

         //Qty
         textlines = doc.splitTextToSize(rowData[i].NF_INVPACKQTY, 1);
         numberOfLine = Math.max(numberOfLine,textlines.length)
         doc.text(textlines,7.74,col6,{align:"right"});
         col6 += (textlines.length)*(lineheight);


         // Draw perpendicular lines
         doc.line(0.5, startPerpendicularLine - .2 , .5,  startPerpendicularLine    + (numberOfLine)*(lineheight)); 
         doc.line(1,   startPerpendicularLine - .2 ,  1,  startPerpendicularLine    + (numberOfLine)*(lineheight)); 
         doc.line(2,   startPerpendicularLine - .2 ,  2,  startPerpendicularLine    + (numberOfLine)*(lineheight)); 
         doc.line(5,   startPerpendicularLine - .2 ,  5,  startPerpendicularLine    + (numberOfLine)*(lineheight)); 
         doc.line(5.8, startPerpendicularLine - .2 , 5.8, startPerpendicularLine    + (numberOfLine)*(lineheight)); 
         doc.line(6.9, startPerpendicularLine - .2 , 6.9, startPerpendicularLine    + (numberOfLine)*(lineheight)); 
         doc.line(7.8, startPerpendicularLine - .2 , 7.8, startPerpendicularLine    + (numberOfLine)*(lineheight)); 


          

         startPositionY = Math.max(col1, col2,col3,col4,col5, col7, col8) ;
         //add line after record
         doc.line(startx, startPositionY ,  (lpagewidth - startx), startPositionY); 

         //
         startPositionY += lineheight;
     }


}